import { readFile } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function runSearch(question, sdkHome, indexConfig) {
  const pkg = join(sdkHome, 'node_modules', '@autorag', 'librarian');
  const { version } = JSON.parse(await readFile(join(pkg, 'package.json'), 'utf8'));
  const { AutoRAGAgent, buildAgentOptions, resolveConfigReadOnly } = await import(pathToFileURL(join(pkg, 'dist', 'index.js')).href);
  const config = resolveConfigReadOnly({ flags: { config: indexConfig } });
  const agent = new AutoRAGAgent({ ...buildAgentOptions(config), permissionMode: 'readonly' });
  const startedAt = new Date();
  const { results, diagnostics } = await agent.searchAllDocuments(question, {
    topK: 3,
    signal: AbortSignal.timeout(85_000)
  });
  const documents = [];
  for (const [index, hit] of results.entries()) {
    // Only passages traced to the configured local hospital collection enter the answer.
    const inCollection = config.searchPaths.some(root => {
      const path = relative(root, hit.source);
      return path && !path.startsWith('..') && !isAbsolute(path);
    });
    if (!inCollection || extname(hit.source).toLowerCase() !== '.md') continue;
    const content = hit.content.replace(/^files\/[^\n]*\n/, '').trim();
    documents.push({
      id: basename(hit.source, extname(hit.source)),
      rank: index + 1,
      title: content.match(/^#\s+(.+)$/m)?.[1]?.trim() || basename(hit.source),
      content,
      score: Number.isFinite(hit.score) ? hit.score : null
    });
  }
  const completed = new Date();
  const codes = diagnostics.map(item => item.code);
  if (!documents.length && diagnostics.some(item => item.severity === 'error' || item.code === 'retrieval-method-failed')) {
    throw new Error('agent_search_unavailable');
  }
  return {
    mode: 'AutoRAG Agent SDK',
    method: 'AutoRAGAgent.searchAllDocuments',
    version,
    startedAt: startedAt.toISOString(),
    elapsedMs: completed - startedAt,
    diagnostics: codes,
    documents
  };
}
