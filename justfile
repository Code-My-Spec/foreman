# The loop and CI reach this project only through these recipes. Each check
# leaves one SARIF file in .code_my_spec/evidence/ through the core plugin's
# evidence writer; the loop and CI give the plugin's place in CODEMYSPEC_PLUGIN.
set shell := ["bash", "-euo", "pipefail", "-c"]

# rustup installs cargo and its tools here, which a service's PATH rarely names.
export PATH := env("CARGO_HOME", env("HOME") / ".cargo") / "bin" + ":" + env("PATH")

# dx at the version of this project's dioxus (Cargo.toml), in a folder of that version's own: a machine keeps one for each
# version its projects use, so no project builds with another's.
dx_version := "0.8.0-alpha.4"
dx_home := env("CARGO_HOME", env("HOME") / ".cargo") / "dx" / dx_version
dx := quote(dx_home / "bin/dx")

evidence := quote(env("CODEMYSPEC_PLUGIN", "set-CODEMYSPEC_PLUGIN-to-the-core-plugin") / "bin/evidence")
structure := quote(env("CODEMYSPEC_PLUGIN", "set-CODEMYSPEC_PLUGIN-to-the-core-plugin") / "bin/structure")
enforcer := quote(env("CODEMYSPEC_PLUGIN", "set-CODEMYSPEC_PLUGIN-to-the-core-plugin") / "bin/enforcer")
junit := env("CARGO_TARGET_DIR", "target") / "nextest/default/junit.xml"

# This copy's development database, a file in the copy's own folder, so two
# copies never share one. Every test makes a database of its own under
# target/sqlx/test-dbs (`#[sqlx::test]`) and removes it when it passes.
export DATABASE_URL := "sqlite:foreman.db?mode=rwc"

# List available recipes
default:
    @just --list

# This project's dx, installed where it is missing.
dx:
    [ -x {{dx}} ] || cargo binstall --no-confirm --locked --root {{quote(dx_home)}} "dioxus-cli@{{dx_version}}"

# Run the app, rebuilding both halves on a change: http://localhost:8080
server: dx
    {{dx}} serve --web

# Both halves as they ship, and the css from the classes in the pages.
build: dx
    {{dx}} build --web

# A new, empty migration: `just migration add_tasks`. Write its SQL, then
# `just run`: every test starts from all migrations.
migration name:
    @f="migrations/$(date -u +%Y%m%d%H%M%S)_{{name}}.sql"; : > "$f"; echo "$f"

# The loop runs this once in a work copy it has just cut, before any step. A
# copy with no build yet starts from the main checkout's (a clone on the disk,
# no bytes copied where the disk can), so it compiles only what it changes.
copy-setup:
    #!/usr/bin/env bash
    set -euo pipefail
    main="$(git worktree list --porcelain | sed -n '1s/^worktree //p')"
    if [ ! -d target ] && [ -d "$main/target" ] && [ "$main" != "$PWD" ]; then
        cp -cR "$main/target" target 2>/dev/null || cp -R --reflink=auto "$main/target" target
    fi
    cargo fetch --locked
    just dx

# The loop runs this in a work copy before removing it. A walk's database is
# its own and goes when the walk ends, so nothing is left to take down.
copy-teardown:
    @true

# Every test, a result per test as SARIF evidence. The loop runs this after QA
# writes a test. Words after the folder choose tests by name:
# `just run "$(mktemp -d)" stories::task_title`. A journey's tests walk the
# app in a browser, so the app is built first.
run _loop_dir *filter: walk-build
    WALK_REPORT_DIR={{quote(_loop_dir)}} {{evidence}} run nextest --junit {{quote(junit)}} --scan tests -- cargo nextest run --features server --no-fail-fast {{filter}}

# Format, then clippy on each half with warnings refused, then the enforcer,
# each as SARIF evidence.
# Then, in a project with a structure file (.code_my_spec/architecture/structure.json),
# the structure check: a use of a name the file does not allow fails static, and
# so certify. It reads both halves at once, from rust-analyzer's index.
static *_loop_dir:
    #!/usr/bin/env bash
    set -euo pipefail
    export EVIDENCE_CORRELATION="${EVIDENCE_CORRELATION:-$(uuidgen | tr 'A-Z' 'a-z')}"
    {{evidence}} run format -- cargo fmt --all -- --check
    {{evidence}} stamp clippy .code_my_spec/evidence/clippy.out -- bash -o pipefail -c \
        'cargo clippy --all-targets --features server --message-format=json -- -D warnings | clippy-sarif'
    {{evidence}} stamp clippy-browser .code_my_spec/evidence/clippy-browser.out -- bash -o pipefail -c \
        'cargo clippy --lib --bins --target wasm32-unknown-unknown --features web --message-format=json -- -D warnings | clippy-sarif'
    just enforce
    if [ -f .code_my_spec/architecture/structure.json ]; then
        {{evidence}} stamp structure .code_my_spec/evidence/structure.out -- {{structure}} rust --format sarif
    fi

# Fails, with SARIF evidence, when a latched scenario or journey stage has no
# test that runs tagged with it (`// criterion: "<id>"`, `// stage: "<id>"`).
enforce:
    {{evidence}} stamp enforcer .code_my_spec/evidence/enforcer.out -- {{enforcer}} --format sarif

# Latches a story's enforced scenarios or a journey's stages (`latch: true`):
# from then on enforce fails unless each has its tagged test. The loop calls it
# when that build starts: `just latch story <file name>`, `just latch journey <file name>`.
latch kind id:
    {{enforcer}} latch {{kind}} {{id}}

# The loop's certify: the static checks.
certify *_loop_dir:
    @just static

# The journeys in a browser (browser/, Playwright). `just walk` builds the app
# and walks every journey; `just walk tests/first-visit.spec` one journey;
# `just walk tests/first-visit.spec -g "'a-stage|the-next'"` some of its stages.
walk *args: walk-build
    just walk-run {{args}}

# The factory's own `harness` program, built from the pinned factory repo (the
# one Cargo.lock names), where Foreman starts it to run an opened folder.
# Built again where the one installed is of another revision, as cargo's own
# record of the install (.crates.toml) tells.
harness_rev := "8ae55398b6636016e42fa58174f99fe666560528"
harness:
    [ -x target/harness/bin/harness ] && grep -qs 'rev={{harness_rev}}#' target/harness/.crates.toml || cargo install --git https://github.com/Code-My-Spec/factory --rev {{harness_rev}} --locked --root target/harness harness

# One folder that runs from anywhere: `dist/foreman/` holds the program
# (`foreman`), its page files (`public/`) and the factory's harness, and nothing
# in it points at this checkout. Copy it where you like and run `foreman` there.
# It does not put `foreman` on the PATH.
release: dx harness
    #!/usr/bin/env bash
    set -euo pipefail
    {{dx}} bundle --web --release
    built="${CARGO_TARGET_DIR:-target}/dx/foreman/release/web"
    rm -rf dist/foreman
    mkdir -p dist/foreman
    cp "$built/server" dist/foreman/foreman
    cp -R "$built/public" dist/foreman/public
    cp target/harness/bin/harness dist/foreman/harness
    if [ "$(uname)" = Darwin ]; then
        codesign --force -s - dist/foreman/foreman
        codesign --force -s - dist/foreman/harness
    fi
    echo "made dist/foreman: run dist/foreman/foreman in a folder that holds a factory"

# What a walk needs: Playwright and its browser, the harness, and the app as built.
walk-build: dx harness
    [ -d browser/node_modules ] || npm ci --prefix browser --silent
    cd browser && npx playwright install chromium >/dev/null
    {{dx}} build --web
    # macOS kills a freshly linked binary whose signature is invalid, and a walk then finds no server.
    [ "$(uname)" != Darwin ] || codesign --force -s - "${CARGO_TARGET_DIR:-target}/dx/foreman/debug/web/server"

# One walk against the app as last built, on a database and a free port of
# the walk's own, so walks run side by side. The database is
# new and empty, and goes when the walk ends; the app's log of a walk that
# fails stays, as .walk-server-<port>.log. A journey's stage test calls
# this through `common::walk`.
walk-run *args:
    #!/usr/bin/env bash
    set -euo pipefail
    port="$(node -e 'const s = require("net").createServer().listen(0, "127.0.0.1", () => { console.log(s.address().port); s.close(); })')"
    db="$(mktemp -d)"
    out="${CARGO_TARGET_DIR:-target}/dx/foreman/debug/web"
    export HARNESS="${HARNESS:-$PWD/target/harness/bin/harness}"
    DATABASE_URL="sqlite:$db/walk.db?mode=rwc" IP=127.0.0.1 PORT=$port DIOXUS_PUBLIC_PATH="$out/public" "$out/server" > ".walk-server-$port.log" 2>&1 &
    trap "kill $!; rm -rf '$db'" EXIT
    for _ in $(seq 60); do curl -sf -o /dev/null "http://127.0.0.1:$port/health" && break; sleep 1; done
    cd browser && BASE_URL="http://127.0.0.1:$port" npx playwright test --output "test-results/$port" {{args}}
    rm -f "../.walk-server-$port.log"

# The loop's demo step: each journey walked once in a browser through the
# stages its tests name, a screenshot of each stage left in <dir> as
# `<journey>/<nn>-<stage>.png` for the owner and attached to the run's
# evidence, which the loop uploads.
demo dir: walk-build
    mkdir -p {{quote(dir)}}
    SLIDES_DIR="$(cd {{quote(dir)}} && pwd)" {{evidence}} run demo --attach {{quote(dir)}} -- just demo-walk

demo-walk:
    #!/usr/bin/env bash
    set -euo pipefail
    for f in tests/journeys/*.rs; do
        stages="$(sed -n 's|^// stage: "\(.*\)"$|\1|p' "$f" | paste -sd'|' -)"
        [ -n "$stages" ] || continue
        # Quoted again as in `common::walk`: `just` pastes arguments into shell text.
        just walk-run "tests/$(basename "$f" .rs | tr _ -).spec" -g "'$stages'"
    done

# A project's own ci checks, run after static.
ci-extra:
    @true

# shortcut: CI skips the walks (its container has no browser), run them there when it has one.
# CI runs this in a clean checkout: the static checks, every test (with a CTRF
# report for the server), and the build that ships.
ci *_loop_dir:
    #!/usr/bin/env bash
    set -euo pipefail
    export EVIDENCE_CORRELATION="${EVIDENCE_CORRELATION:-$(uuidgen | tr 'A-Z' 'a-z')}"
    just static
    just ci-extra
    just dx
    {{evidence}} run nextest --junit {{quote(junit)}} --ctrf --scan tests -- cargo nextest run --features server --no-fail-fast -E 'not (test(/^journeys::/) | test(/^requests::browser::/))'
    {{evidence}} run build -- {{dx}} bundle --web --release
