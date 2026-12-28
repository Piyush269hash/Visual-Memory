# Visual Memory

An open-source, local-first alternative to NotebookLM for working with your own sources. Create notebooks, add documents, ask source-grounded questions, inspect citations and save answers as notes.

## Start locally

Requires Node.js 24 or newer and npm.

~~~sh
npm ci
npm run dev
~~~

Open the URL printed by Vite. Create a notebook, add PDF, TXT, Markdown or CSV files, or paste text. Select the sources to include and ask a question. Click a citation to inspect the passage and page number.

Without a model, the app returns matching source passages using local text retrieval. Summaries sample passages across selected sources. This mode is useful for finding evidence and does not generate a synthesized answer.

## Optional local AI

For generated answers, install Ollama and pull a model of your choice. Set `OLLAMA_MODEL` in the environment before starting the app. For example, in PowerShell

~~~powershell
ollama pull llama3.2
$env:OLLAMA_MODEL = "llama3.2"
npm run dev
~~~

On macOS or Linux, use `OLLAMA_MODEL=llama3.2 npm run dev`. The local middleware sends the question and retrieved passages to Ollama at `127.0.0.1:11434`. The app displays the configured model toggle. Model output may be inaccurate, so check the cited passages.

## Storage and limitations

Notebooks are stored in the browser's IndexedDB for the current origin. Clearing site data removes them. Data does not sync across browsers or devices. PDF import extracts text and preserves page references. Scanned PDFs require OCR before import. Files are limited to 20 MB each.

Saved answers can be exported as Markdown. The previous screenshot notebook remains available at `/legacy.html` and retains its separate local storage.

## Build and run

~~~sh
npm test
npm run lint
npm run build
npm run preview
~~~

The preview server supports the optional Ollama middleware when `OLLAMA_MODEL` is set. A static host can serve `dist/` at the domain root for passage search and local storage. Local AI requires the Node middleware and Ollama on the same machine. Vite preview is intended for local preview.

## Contributing

Open an issue or pull request with a description and tests. Run the checks above before submitting.

## License

MIT. See [LICENSE](LICENSE).
