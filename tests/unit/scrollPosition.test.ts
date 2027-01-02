// @vitest-environment happy-dom
import { EditorView } from "@codemirror/view";
import { getScrollPosition, setScrollPosition } from "cm/editorUtils";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

let view: EditorView;

beforeEach(() => {
	view = new EditorView({ parent: document.body, doc: "first\nsecond\nthird" });
	view.scrollDOM.scrollTop = 40;
});

afterEach(() => view.destroy());

it("saves the text row at the top and its distance from the edge", () => {
	showEditor();
	const findText = vi.spyOn(view, "posAtCoords").mockReturnValue(6);
	vi.spyOn(view, "coordsAtPos").mockReturnValue({
		left: 0,
		right: 0,
		top: 88,
		bottom: 108,
	});

	expect(getScrollPosition(view)).toEqual({
		scrollTop: 40,
		scrollLeft: 0,
		scrollAnchor: { pos: 6, offset: -12 },
	});
	expect(findText).toHaveBeenCalledWith({ x: 0, y: 101 }, false);
});

it("saves only the offset while the editor is hidden", () => {
	expect(getScrollPosition(view).scrollAnchor).toBeNull();
});

it("scrolls to the saved text instead of the saved offset", () => {
	const dispatch = vi.spyOn(view, "dispatch");
	const scrollTo = vi.spyOn(EditorView, "scrollIntoView");
	const measure = vi.spyOn(view, "elementAtHeight");

	setScrollPosition(view, 900, 0, { pos: 6, offset: -12 });
	expect(scrollTo).toHaveBeenLastCalledWith(6, { y: "start", yMargin: -12 });
	expect(dispatch).toHaveBeenCalledOnce();
	expect(measure).toHaveBeenCalledOnce();
	expect(view.scrollDOM.scrollTop).not.toBe(900);

	// The file can be shorter than when the position was saved.
	setScrollPosition(view, 900, 0, { pos: 500, offset: 0 });
	expect(scrollTo).toHaveBeenLastCalledWith(view.state.doc.length, {
		y: "start",
		yMargin: 0,
	});
});

it("uses the saved offset for sessions without a text position", () => {
	const dispatch = vi.spyOn(view, "dispatch");

	setScrollPosition(view, 900, 0, null);

	expect(view.scrollDOM.scrollTop).toBe(900);
	expect(dispatch).not.toHaveBeenCalled();
});

function showEditor() {
	Object.defineProperty(view.scrollDOM, "clientHeight", { value: 700 });
	vi.spyOn(view.scrollDOM, "getBoundingClientRect").mockReturnValue(
		new DOMRect(0, 100, 400, 700),
	);
}
