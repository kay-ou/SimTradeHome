import { useEffect, useRef } from 'react';
import * as monaco from 'monaco-editor/esm/vs/editor/editor.api.js';
import 'monaco-editor/esm/vs/basic-languages/python/python.contribution.js';

self.MonacoEnvironment = { getWorker: () => new Worker(new URL('./editor.worker.js', import.meta.url), { type: 'module' }) };

export default function Editor({ value, onChange, onSave, dark, fontSize, guiding }) {
    const container = useRef(null);
    const instance = useRef(null);
    const callbacks = useRef({ onChange, onSave });
    callbacks.current = { onChange, onSave };
    useEffect(() => {
        const editor = monaco.editor.create(container.current, {
            value, language: 'python', theme: dark ? 'vs-dark' : 'vs-light', fontSize,
            minimap: { enabled: false }, automaticLayout: true, scrollBeyondLastLine: false,
            wordWrap: 'on', scrollbar: { verticalScrollbarSize: 6, horizontalScrollbarSize: 6, useShadows: false }
        });
        instance.current = editor;
        const listener = editor.onDidChangeModelContent(event => { if (!event.isFlush) callbacks.current.onChange(editor.getValue()); });
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => callbacks.current.onSave());
        return () => { listener.dispose(); editor.getModel()?.dispose(); editor.dispose(); };
    }, []);
    useEffect(() => { if (instance.current && instance.current.getValue() !== value) instance.current.setValue(value); }, [value]);
    useEffect(() => { monaco.editor.setTheme(dark ? 'vs-dark' : 'vs-light'); }, [dark]);
    useEffect(() => { instance.current?.updateOptions({ fontSize }); }, [fontSize]);
    useEffect(() => {
        if (!guiding) return;
        const line = value.split('\n').findIndex(text => text.includes('context.short_window =')) + 1;
        if (line > 0) instance.current?.revealLineInCenter(line);
    }, [guiding, value]);
    return <div className="python-editor" ref={container} />;
}
