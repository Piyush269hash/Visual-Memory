import type { IncomingMessage, ServerResponse } from 'node:http'
export function notebookApi(req: IncomingMessage, res: ServerResponse, next: () => void): void
export function parseFinalAnswer(content: string): string
