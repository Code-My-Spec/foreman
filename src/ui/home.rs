use dioxus::prelude::*;

#[component]
pub fn Home() -> Element {
    let mut count = use_signal(|| 0);

    rsx! {
        h1 { class: "text-3xl font-bold", "Foreman" }
        // Only the browser does this: it shows the page woke up.
        div {
            button { id: "counter", class: "btn btn-outline mt-6", onclick: move |_| count += 1,
                "Clicked {count} times"
            }
        }
    }
}
