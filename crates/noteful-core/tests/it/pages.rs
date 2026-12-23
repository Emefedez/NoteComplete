use base64::{engine::general_purpose::STANDARD, Engine};
use noteful_core::{Editor, Line, NewPage, NewPdf, Package, PdfPlacement};

fn line() -> Line {
    Line {
        part: None,
        points: vec![[10., 10.], [80., 40.], [120., 90.]],
        width: 4.,
        rgba: [0., 0., 1., 1.],
        tool: 0,
        layer: 0,
        shape: None,
        square: false,
        pressure: None,
        under: false,
        joined: false,
    }
}
fn blank(w: f64, h: f64) -> NewPage {
    NewPage {
        words: vec![],
        size: [w, h],
        pdf: None,
    }
}
fn sizes(editor: &Editor) -> Vec<[f64; 2]> {
    serde_json::from_value(editor.view(0).unwrap()["page_sizes"].clone()).unwrap()
}

#[test]
fn inserted_pages_keep_earlier_edits_on_their_pages_through_undo_project_and_export() {
    let source = crate::samples::EXAM;
    let mut editor = Editor::open(source).unwrap();
    let original = sizes(&editor);
    assert_eq!(original.len(), 3);
    editor.add_line(1, line()).unwrap();
    editor
        .insert_pages(1, vec![blank(2000., 1000.)], None)
        .unwrap();
    assert_eq!(editor.page_order(), vec![0, 3, 1, 2]);
    assert_eq!(sizes(&editor)[1], [2000., 1000.]);
    let second = editor.slot(2).unwrap();
    assert_eq!(second, 1);
    assert_eq!(editor.view(second).unwrap()["visible_added"], 1);
    assert_eq!(editor.view(second).unwrap()["page"], 2);
    let inserted = editor.slot(1).unwrap();
    editor.add_line(inserted, line()).unwrap();
    editor
        .insert_pages(0, vec![blank(500., 700.)], None)
        .unwrap();
    editor
        .insert_pages(5, vec![blank(600., 600.)], None)
        .unwrap();
    assert_eq!(editor.page_order(), vec![4, 0, 3, 1, 2, 5]);
    editor.undo();
    assert_eq!(editor.page_order().len(), 5);
    editor.redo();
    assert_eq!(editor.page_order().len(), 6);

    let reopened = Editor::open_project(&editor.save_project().unwrap()).unwrap();
    assert_eq!(reopened.page_order(), editor.page_order());
    assert_eq!(sizes(&reopened), sizes(&editor));

    let bytes = editor.export_noteful().unwrap();
    assert_eq!(Package::parse(&bytes).unwrap().rebuild().unwrap(), bytes);
    let native = Editor::open(&bytes).unwrap();
    let exported = sizes(&native);
    assert_eq!(
        exported,
        sizes(&editor),
        "native page order follows the display order"
    );
    assert_eq!(exported[1], original[0]);
    assert_eq!(exported[2], [2000., 1000.]);
    assert_eq!(
        native.view(2).unwrap()["visible_imported"],
        1,
        "ink drawn on the inserted page"
    );
    let before = Editor::open(source).unwrap().view(1).unwrap()["visible_imported"]
        .as_u64()
        .unwrap();
    assert_eq!(
        native.view(3).unwrap()["visible_imported"]
            .as_u64()
            .unwrap(),
        before + 1,
        "ink drawn before the insertion stays on the original second page"
    );
}

#[test]
fn cached_page_order_follows_an_edit_that_discards_redo() {
    let mut e = Editor::create_document("Pages", &[[595., 842.]; 3], &[]).unwrap();
    e.move_page(0, 2).unwrap();
    assert_eq!(e.slot(0).unwrap(), 1);
    e.undo();
    e.add_line(0, line()).unwrap();
    assert_eq!(e.slot(0).unwrap(), 0);
    e.redo();
    assert_eq!(e.page_order(), vec![0, 1, 2]);
    assert_eq!(e.view(0).unwrap()["visible_added"], 1);
}

#[test]
fn inserted_pdf_pages_embed_the_pdf_and_place_it_in_a_wider_page() {
    let pdf = b"%PDF-1.7\ninserted slides\n%%EOF".to_vec();
    let mut editor = Editor::create_document("Base", &[[1091., 1543.]], &[]).unwrap();
    let pages = (0..2)
        .map(|i| NewPage {
            words: vec![],
            size: [2242.6, 990.],
            pdf: Some(PdfPlacement {
                resource: "slides-1".into(),
                page_index: i,
                rect: Some([0., 0., 1320., 990.]),
            }),
        })
        .collect();
    let new = NewPdf {
        id: "slides-1".into(),
        base64: STANDARD.encode(&pdf),
    };
    editor.insert_pages(1, pages, Some(new)).unwrap();
    assert_eq!(editor.pdf_bytes("slides-1").unwrap(), pdf);
    let wide = editor.view(editor.slot(2).unwrap()).unwrap();
    assert_eq!(wide["pdf_background"]["page_index"], 1);
    assert_eq!(
        wide["pdf_background"]["rect"],
        serde_json::json!([0., 0., 1320., 990.])
    );

    let native = Editor::open(&editor.export_noteful().unwrap()).unwrap();
    assert_eq!(native.page_order().len(), 3);
    assert_eq!(native.pdf_bytes("slides-1").unwrap(), pdf);
    assert_eq!(
        native.view(1).unwrap()["pdf_background"]["rect"],
        serde_json::json!([0., 0., 1320., 990.])
    );
    assert_eq!(native.view(2).unwrap()["pdf_background"]["page_index"], 1);
}

#[test]
fn invalid_insertions_are_rejected_without_changing_history() {
    let mut editor = Editor::create_document("Base", &[[600., 800.]], &[]).unwrap();
    for (at, pages, pdf) in [
        (2, vec![blank(100., 100.)], None),
        (0, vec![], None),
        (0, vec![blank(f64::NAN, 100.)], None),
        (0, vec![blank(1., 100.)], None),
        (
            0,
            vec![NewPage {
                words: vec![],
                size: [100., 100.],
                pdf: Some(PdfPlacement {
                    resource: "missing".into(),
                    page_index: 0,
                    rect: None,
                }),
            }],
            None,
        ),
        (
            0,
            vec![blank(100., 100.)],
            Some(NewPdf {
                id: "x".into(),
                base64: STANDARD.encode(b"not a pdf"),
            }),
        ),
    ] {
        assert!(editor.insert_pages(at, pages, pdf).is_err());
    }
    assert_eq!(editor.view(0).unwrap()["edit_count"], 0);
    assert!(editor.slot(1).is_err());
}

#[test]
fn resized_pages_keep_their_pdf_in_place_through_undo_project_and_export() {
    let source = crate::samples::EXAM;
    let mut editor = Editor::open(source).unwrap();
    let original = sizes(&editor);
    let [w, h] = original[0];
    let pdf = editor.view(0).unwrap()["pdf_background"]["rect"].clone();
    assert!(editor.resize_page(0, [5., h], None).is_err());
    editor.resize_page(0, [w * 1.5, h], None).unwrap();
    editor.add_line(0, line()).unwrap();
    let view = editor.view(0).unwrap();
    assert_eq!(view["size"], serde_json::json!([w * 1.5, h]));
    assert_eq!(view["pdf_background"]["rect"], pdf);
    assert!(view["svg"]
        .as_str()
        .unwrap()
        .contains(&format!("viewBox=\"0 0 {} {h}\"", w * 1.5)));
    editor
        .insert_pages(3, vec![blank(400., 300.)], None)
        .unwrap();
    editor.resize_page(3, [800., 300.], None).unwrap();
    editor
        .resize_page(2, [w, h * 2.], Some([0., 0., w, h * 2.]))
        .unwrap();
    assert_eq!(sizes(&editor)[0], [w * 1.5, h]);
    assert_eq!(sizes(&editor)[3], [800., 300.]);
    let restored = Editor::open_project(&editor.save_project().unwrap()).unwrap();
    let (a, b) = (restored.view(2).unwrap(), editor.view(2).unwrap());
    for (k, v) in a.as_object().unwrap() {
        assert!(
            v == &b[k],
            "{k}: {} vs {}",
            v.to_string().chars().take(300).collect::<String>(),
            b[k].to_string().chars().take(300).collect::<String>()
        );
    }
    let bytes = editor.export_noteful().unwrap();
    assert_eq!(Package::parse(&bytes).unwrap().rebuild().unwrap(), bytes);
    let native = Editor::open(&bytes).unwrap();
    assert_eq!(sizes(&native), sizes(&editor));
    for page in [0, 2] {
        assert_eq!(
            native.view(page).unwrap()["pdf_background"]["rect"],
            editor.view(page).unwrap()["pdf_background"]["rect"]
        );
    }
    assert_eq!(
        native.view(0).unwrap()["visible_imported"]
            .as_u64()
            .unwrap(),
        view["visible_imported"].as_u64().unwrap() + 1
    );
    editor.undo();
    editor.undo();
    editor.undo();
    editor.undo();
    assert_eq!(sizes(&editor)[0], [w * 1.5, h]);
    editor.undo();
    editor.undo();
    assert_eq!(sizes(&editor), original);
}

#[test]
fn moving_pages_reorders_pages_through_undo_project_and_export() {
    let source = crate::samples::EXAM;
    let mut editor = Editor::open(source).unwrap();
    let original_sizes = sizes(&editor);
    let baseline_imported: Vec<usize> = (0..3)
        .map(|p| {
            editor.view(p).unwrap()["visible_imported"]
                .as_u64()
                .unwrap() as usize
        })
        .collect();
    assert_eq!(editor.page_order(), vec![0, 1, 2]);

    assert!(editor.move_page(0, 3).is_err());
    assert!(editor.move_page(3, 0).is_err());
    editor.move_page(1, 1).unwrap();
    assert_eq!(editor.page_order(), vec![0, 1, 2]);

    editor.add_line(0, line()).unwrap();
    editor.add_line(2, line()).unwrap();
    editor
        .insert_pages(1, vec![blank(2000., 1000.)], None)
        .unwrap();
    assert_eq!(editor.page_order(), vec![0, 3, 1, 2]);
    editor.add_line(3, line()).unwrap();

    editor.move_page(0, 2).unwrap();
    assert_eq!(editor.page_order(), vec![3, 1, 0, 2]);
    editor.move_page(3, 1).unwrap();
    assert_eq!(editor.page_order(), vec![3, 2, 1, 0]);
    assert_eq!(editor.slot(0).unwrap(), 3);
    assert_eq!(editor.slot(3).unwrap(), 0);
    assert_eq!(
        editor.view(0).unwrap()["page_order"],
        serde_json::json!([3, 2, 1, 0])
    );

    editor.undo();
    assert_eq!(editor.page_order(), vec![3, 1, 0, 2]);
    editor.redo();
    assert_eq!(editor.page_order(), vec![3, 2, 1, 0]);

    let reloaded = Editor::open_project(&editor.save_project().unwrap()).unwrap();
    assert_eq!(reloaded.page_order(), vec![3, 2, 1, 0]);
    assert_eq!(
        sizes(&reloaded),
        vec![
            [2000., 1000.],
            original_sizes[2],
            original_sizes[1],
            original_sizes[0],
        ]
    );
    assert_eq!(reloaded.view(3).unwrap()["visible_added"], 1);
    assert_eq!(reloaded.view(2).unwrap()["visible_added"], 1);
    assert_eq!(reloaded.view(1).unwrap()["visible_added"], 0);
    assert_eq!(reloaded.view(0).unwrap()["visible_added"], 1);

    let exported = Editor::open(&editor.export_noteful().unwrap()).unwrap();
    assert_eq!(exported.page_order(), vec![0, 1, 2, 3]);
    assert_eq!(
        sizes(&exported),
        vec![
            [2000., 1000.],
            original_sizes[2],
            original_sizes[1],
            original_sizes[0],
        ]
    );
    assert_eq!(exported.view(0).unwrap()["visible_imported"], 1);
    assert_eq!(
        exported.view(1).unwrap()["visible_imported"],
        baseline_imported[2] + 1
    );
    assert_eq!(
        exported.view(2).unwrap()["visible_imported"],
        baseline_imported[1]
    );
    assert_eq!(
        exported.view(3).unwrap()["visible_imported"],
        baseline_imported[0] + 1
    );
}

#[test]
fn changing_page_pdf_background_dedups_and_prunes_unused_pdfs() {
    let source = crate::samples::EXAM;
    let mut editor = Editor::open(source).unwrap();
    let pdf1 = b"%PDF-1.7\nfirst replacement pdf payload\n%%EOF".to_vec();
    let mut pdf2 = b"%PDF-1.7\nsecond replacement".to_vec();
    pdf2.extend_from_slice(&vec![b' '; 4096]);
    pdf2.extend_from_slice(b"\n%%EOF");
    let orig_size = sizes(&editor)[1];

    editor
        .set_page_backgrounds(
            vec![noteful_core::PageBackground {
                page: 1,
                size: orig_size,
                pdf: Some(PdfPlacement {
                    resource: "bg-1".into(),
                    page_index: 2,
                    rect: Some([10., 20., 400., 500.]),
                }),
            }],
            Some(NewPdf {
                id: "bg-1".into(),
                base64: STANDARD.encode(&pdf1),
            }),
        )
        .unwrap();
    let v1 = editor.view(1).unwrap();
    assert_eq!(v1["pdf_background"]["resource_id"], "bg-1");
    assert_eq!(v1["pdf_background"]["page_index"], 2);
    assert_eq!(
        v1["pdf_background"]["rect"],
        serde_json::json!([10., 20., 400., 500.])
    );

    editor
        .set_page_backgrounds(
            vec![noteful_core::PageBackground {
                page: 2,
                size: [800., 600.],
                pdf: Some(PdfPlacement {
                    resource: "bg-dup".into(),
                    page_index: 0,
                    rect: None,
                }),
            }],
            Some(NewPdf {
                id: "bg-dup".into(),
                base64: STANDARD.encode(&pdf1),
            }),
        )
        .unwrap();
    assert_eq!(
        editor.view(2).unwrap()["pdf_background"]["resource_id"],
        "bg-1"
    );
    assert_eq!(
        editor
            .pdf_resources()
            .iter()
            .filter(|(id, _)| id == "bg-dup")
            .count(),
        0
    );

    editor
        .set_page_backgrounds(
            (0..3)
                .map(|slot| noteful_core::PageBackground {
                    page: slot,
                    size: [700., 900.],
                    pdf: Some(PdfPlacement {
                        resource: "bg-2".into(),
                        page_index: slot as u64,
                        rect: None,
                    }),
                })
                .collect(),
            Some(NewPdf {
                id: "bg-2".into(),
                base64: STANDARD.encode(&pdf2),
            }),
        )
        .unwrap();

    let proj = editor.save_project().unwrap();
    let reopened = Editor::open_project(&proj).unwrap();
    assert_eq!(
        reopened.view(0).unwrap()["pdf_background"]["resource_id"],
        "bg-2"
    );

    let (mark, _) = editor.history_mark().unwrap();
    let compacted = editor.compact_history(mark).unwrap();
    assert!(compacted.bytes_after <= compacted.bytes_before);

    let exported_bytes = editor.export_noteful().unwrap();
    let pkg = Package::parse(&exported_bytes).unwrap();
    assert!(pkg
        .blocks
        .iter()
        .all(|b| b.id != "bg-1" && (b.kind != "pdf" || b.id == "bg-2")));
    let reopened_native = Editor::open(&exported_bytes).unwrap();
    assert_eq!(reopened_native.pdf_bytes("bg-2").unwrap(), pdf2);
    assert_eq!(
        reopened_native.view(1).unwrap()["pdf_background"]["page_index"],
        1
    );
    assert!(reopened_native.view(1).unwrap()["warnings"]
        .as_array()
        .unwrap()
        .is_empty());

    editor
        .set_page_backgrounds(
            vec![noteful_core::PageBackground {
                page: 0,
                size: [700., 900.],
                pdf: None,
            }],
            None,
        )
        .unwrap();
    assert!(editor.view(0).unwrap()["pdf_background"].is_null());
    let cleared_native = Editor::open(&editor.export_noteful().unwrap()).unwrap();
    assert!(cleared_native.view(0).unwrap()["pdf_background"].is_null());
    assert!(cleared_native.view(0).unwrap()["warnings"]
        .as_array()
        .unwrap()
        .is_empty());
}

#[test]
fn delete_page_keeps_slots_undo_and_exports_in_display_order() {
    let mut editor = Editor::open(crate::samples::EXAM).unwrap();
    let original = sizes(&editor);
    editor
        .insert_pages(1, vec![blank(2000., 1000.)], None)
        .unwrap();
    editor.move_page(0, 3).unwrap();
    editor.delete_page(1).unwrap();
    assert_eq!(editor.page_order(), vec![3, 2, 0]);
    assert_eq!(
        editor.view(2).unwrap()["page_order"],
        serde_json::json!([3, 2, 0])
    );
    editor.undo();
    assert_eq!(editor.page_order(), vec![3, 1, 2, 0]);
    editor.redo();
    let restored = Editor::open_project(&editor.save_project().unwrap()).unwrap();
    assert_eq!(restored.page_order(), vec![3, 2, 0]);
    let native = Editor::open(&restored.export_noteful().unwrap()).unwrap();
    assert_eq!(
        sizes(&native),
        vec![[2000., 1000.], original[2], original[0]]
    );
    editor.delete_page(0).unwrap();
    editor.delete_page(1).unwrap();
    assert!(editor.delete_page(0).is_err());
    assert_eq!(editor.page_order(), vec![2]);
}

#[test]
fn inserted_paper_is_an_indexed_pdf_across_repeated_native_exports() {
    let mut editor = Editor::open(crate::samples::EXAM).unwrap();
    editor
        .insert_pages(
            1,
            vec![blank(500., 700.), blank(600., 400.), blank(500., 700.)],
            None,
        )
        .unwrap();
    let first = editor.export_noteful().unwrap();
    let mut reopened = Editor::open(&first).unwrap();
    let package = Package::parse(&first).unwrap();
    let paper = reopened.scene.pages[1].pdf_background.as_ref().unwrap();
    assert!(package
        .resource(&paper.resource_id)
        .unwrap()
        .starts_with(b"%PDF-"));
    for (slot, expected) in [(1, 0), (2, 1), (3, 0)] {
        let bg = reopened.scene.pages[slot].pdf_background.as_ref().unwrap();
        assert_eq!(bg.resource_id, paper.resource_id);
        assert_eq!(bg.page_index, expected);
    }
    let old_id = paper.resource_id.clone();
    reopened
        .insert_pages(0, vec![blank(300., 300.)], None)
        .unwrap();
    let second = reopened.export_noteful().unwrap();
    let final_note = Editor::open(&second).unwrap();
    assert_eq!(sizes(&reopened), sizes(&final_note));
    assert_ne!(
        final_note.scene.pages[0]
            .pdf_background
            .as_ref()
            .unwrap()
            .resource_id,
        old_id
    );
    assert_eq!(
        final_note.scene.pages[2]
            .pdf_background
            .as_ref()
            .unwrap()
            .resource_id,
        old_id
    );
}

#[test]
fn official_blank_templates_are_shared_without_replacing_the_grid() {
    for (count, source) in [
        (
            1,
            include_bytes!("../../../../samples/1pag (noteful).noteful").as_slice(),
        ),
        (
            2,
            include_bytes!("../../../../samples/2pag (noteful).noteful").as_slice(),
        ),
        (
            3,
            include_bytes!("../../../../samples/3pagunaesdistinta (noteful).noteful").as_slice(),
        ),
    ] {
        let mut editor = Editor::open(source).unwrap();
        let size = sizes(&editor)[0];
        let white = editor.view(0).unwrap()["pdf_background"].clone();
        let last = editor.view(count - 1).unwrap()["pdf_background"].clone();
        if count == 3 {
            assert_ne!(white, last);
        }
        editor
            .insert_pages(1, vec![blank(size[0], size[1])], None)
            .unwrap();
        let bytes = editor.export_noteful().unwrap();
        let reopened = Editor::open(&bytes).unwrap();
        assert_eq!(sizes(&reopened).len(), count + 1);
        assert_eq!(reopened.view(1).unwrap()["pdf_background"], white);
        assert_eq!(reopened.view(count).unwrap()["pdf_background"], last);
        assert_eq!(
            Package::parse(&bytes).unwrap().blocks.len(),
            Package::parse(source).unwrap().blocks.len()
        );
    }
}
