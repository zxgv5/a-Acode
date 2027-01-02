// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { parse } from "@babel/parser";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { afterEach, expect, it, vi } from "vitest";

interface ViewportContext extends vm.Context {
	editor: EditorView;
	applyFileToEditor(file: object, options?: { forceRecreate?: boolean }): void;
}

const source = readFileSync("src/lib/editorManager.js", "utf8");
const SHOWN = {
	scrollTop: 300,
	scrollLeft: 0,
	scrollAnchor: { pos: 6, offset: -4 },
};
const NAMES = [
	"applyFileToEditor",
	"getRawEditorState",
	"getShownViewport",
	"isReusableEditorState",
	"restoreViewport",
];

afterEach(() => document.body.replaceChildren());

it("keeps the shown text in place when the shown file is applied again", () => {
	const { context, file, restoreSaved, getScrollPosition, setScrollPosition } =
		setup();

	// Startup rebuilds the shown file, then applies it again right away.
	context.applyFileToEditor(file, { forceRecreate: true });
	context.applyFileToEditor(file);

	expect(restoreSaved).not.toHaveBeenCalled();
	expect(getScrollPosition).toHaveBeenCalledTimes(2);
	expect(setScrollPosition).toHaveBeenCalledTimes(2);
	expect(setScrollPosition).toHaveBeenLastCalledWith(
		context.editor,
		SHOWN.scrollTop,
		SHOWN.scrollLeft,
		SHOWN.scrollAnchor,
	);
	// Each position must be applied before the next one is read.
	expect(setScrollPosition.mock.invocationCallOrder[0]).toBeLessThan(
		getScrollPosition.mock.invocationCallOrder[1],
	);
	context.editor.destroy();
});

it("restores the saved position when another file is shown or the editor is hidden", () => {
	const { context, editor, file, restoreSaved } = setup();
	const other = createFile("other file");
	context.applyFileToEditor(other);
	expect(restoreSaved).toHaveBeenLastCalledWith(other);

	Object.defineProperty(editor.scrollDOM, "clientHeight", { value: 0 });
	context.applyFileToEditor(other, { forceRecreate: true });
	expect(restoreSaved).toHaveBeenCalledTimes(2);

	context.applyFileToEditor(file);
	expect(restoreSaved).toHaveBeenLastCalledWith(file);
	editor.destroy();
});

function createFile(doc: string) {
	return {
		type: "editor",
		loaded: true,
		loading: false,
		editable: true,
		session: EditorState.create({ doc }),
	};
}

function setup() {
	const file = createFile("first\nsecond\nthird");
	const editor = new EditorView({
		parent: document.body,
		state: file.session,
	});
	Object.defineProperty(editor.scrollDOM, "clientHeight", {
		configurable: true,
		value: 700,
	});
	const restoreSaved = vi.fn();
	const getScrollPosition = vi.fn(() => SHOWN);
	const setScrollPosition = vi.fn();
	const empty = () => [];
	const noop = () => {};
	const context = vm.createContext({
		editor,
		EditorState,
		appSettings: { value: {} },
		loadingPreviews: new WeakMap(),
		languageCompartment: { of: empty },
		lspCompartment: { of: empty },
		readOnlyCompartment: { of: empty },
		themeCompartment: { of: empty },
		canvasRenderer: false,
		pointerCursorVisibilityExtension: [],
		shiftClickSelectionExtension: [],
		multiCursorSelectionExtension: [],
		touchSelectionUpdateExtension: [],
		getEditorExtensionSignature: () => "extensions",
		getFileLanguageSignature: () => "language",
		getEmmetSyntaxForFile: noop,
		createMainEditorExtensions: empty,
		createEmmetExtensionSet: empty,
		createConfiguredBaseExtensions: empty,
		createEditorReadOnlyExtension: empty,
		getBaseExtensionsFromOptions: empty,
		getCommandKeymapExtension: empty,
		getConfiguredThemeExtension: empty,
		getDocSyncListener: empty,
		quickToolsModifierInput: empty,
		resolveLanguageExtension: empty,
		search: empty,
		getAllFolds: empty,
		shouldApplyLanguage: () => false,
		applyCurrentEditorOptions: noop,
		cancelPendingScrollRestore: noop,
		maybeAttachEmmetCompletions: noop,
		restoreSelection: noop,
		scheduleLspForFile: noop,
		suppressCursorReveal: noop,
		syncCommandKeymap: noop,
		syncEmmetForFile: noop,
		getScrollPosition,
		setScrollPosition,
		restoreFileScrollPosition: restoreSaved,
		warnRecoverable: (_message: string, error: unknown) => {
			throw error;
		},
	}) as ViewportContext;
	// Run the real functions with a real EditorView; omit the rest of the app.
	vm.runInContext(getManagerFunctions(), context);
	return {
		context,
		editor,
		file,
		restoreSaved,
		getScrollPosition,
		setScrollPosition,
	};
}

function getManagerFunctions(): string {
	const manager = parse(source, {
		sourceType: "module",
		plugins: ["jsx"],
	}).program.body.find(
		(node) =>
			node.type === "FunctionDeclaration" && node.id?.name === "EditorManager",
	);
	if (manager?.type !== "FunctionDeclaration") {
		throw new Error("EditorManager not found");
	}
	return manager.body.body
		.filter(
			(node) =>
				node.type === "FunctionDeclaration" &&
				NAMES.includes(node.id?.name ?? ""),
		)
		.map((node) => source.slice(node.start ?? 0, node.end ?? 0))
		.join("\n");
}
