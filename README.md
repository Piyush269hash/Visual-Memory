# Visual Memory

A local-first learning notebook for turning screenshots and observations into reusable Markdown notes.

## Get started

Use Node.js 24 or newer and npm.

~~~sh
npm ci
npm run dev
~~~

Open the URL printed by Vite. Create a note, add an image by selecting a PNG, JPEG or WebP file (or pasting an image), and save. Search the library by title, insight, context, source or tag. Schedule a saved note for a later review using the day buttons.

## Data and exports

Notes and images are stored in the current browser's IndexedDB on the current origin. They do not sync between devices. Clearing site data or using a different browser or origin can make the library unavailable. Export a JSON backup regularly and use **Import backup** to restore it. Import merges by ID and replaces matching notes after confirmation.

**Export Markdown** downloads a ZIP containing Markdown notes and their image attachments. Extract it into an Obsidian vault or any Markdown folder. Backups include the complete library, including images.

## Build and deploy

~~~sh
npm run test
npm run lint
npm run build
npm run preview
~~~

Deploy the generated `dist/` directory to a static hosting provider at the domain root. The app requires a modern browser with IndexedDB and a secure context (HTTPS or localhost). A new deployment on a different origin starts with an empty library. Use the backup and import tools to move data.

## Scope

This release supports manual image capture and note creation. Automatic desktop capture, speech transcription, AI generation and GitHub sync are planned integrations and are not included. There is no server or account system.

## Contributing

Open an issue describing the change, or submit a pull request with tests. Run the checks above before submitting.

## License

MIT. See [LICENSE](LICENSE).
