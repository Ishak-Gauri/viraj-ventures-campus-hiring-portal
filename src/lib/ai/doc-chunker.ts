import "server-only";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { fingerprint } from "./fingerprint";
import { buildIndex, type DocIndex } from "./doc-retrieval";

/**
 * Indexing step of RAG: split an uploaded document into overlapping chunks with LangChain's
 * RecursiveCharacterTextSplitter (keeps paragraphs/sentences together) and build the BM25 index.
 * Indexes are cached per document (SHA-256 of the text), so generating again from the same file
 * re-uses the index.
 */
const CHUNK_SIZE = 1500; // characters (~375 tokens)
const CHUNK_OVERLAP = 150;
const CACHE_MAX = 20;
const cache = new Map<string, DocIndex>();

export async function indexDocument(text: string): Promise<DocIndex> {
  const key = fingerprint(text);
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit); // most recently used last
    return hit;
  }
  const splitter = new RecursiveCharacterTextSplitter({
    chunkSize: CHUNK_SIZE,
    chunkOverlap: CHUNK_OVERLAP,
    separators: ["\n\n", "\n", ". ", "? ", "! ", "; ", ", ", " ", ""],
  });
  const chunks = (await splitter.splitText(text)).map((c) => c.trim()).filter(Boolean);
  const index = buildIndex(chunks.length ? chunks : [text]);
  cache.set(key, index);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value as string);
  return index;
}
