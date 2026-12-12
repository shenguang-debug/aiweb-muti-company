use pdfium_render::prelude::*;

fn main() {
    let dll = std::path::Path::new("lib/pdfium.dll");
    println!("dll exists {}", dll.is_file());
    let bindings = Pdfium::bind_to_library(dll).expect("bind");
    let pdfium = Pdfium::new(bindings);
    let path = std::env::args().nth(1).unwrap_or_else(|| "var/ide/workspace/read-me.pdf".into());
    let doc = pdfium.load_pdf_from_file(&path, None).expect("open");
    println!("pages {}", doc.pages().len());
    let page = doc.pages().get(0).expect("page");
    let text = page.text().expect("text").all();
    println!("text {text}");
}
