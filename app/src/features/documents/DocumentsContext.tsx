import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';

import {
  deleteDocumentFile,
  loadStoredDocuments,
  persistDocumentFile,
  saveStoredDocuments,
} from './documentFiles';

/** Categories a saved document can belong to. */
export type DocumentCategory = 'identity' | 'education' | 'banking' | 'photo_signature' | 'other';

/** A document kept locally on the device (metadata plus a copied file). */
export type LocalDocument = {
  id: string;
  title: string;
  category: DocumentCategory;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  uri: string;
  addedAt: string;
};

/** Input required to add a document; the picked file is copied into app storage. */
export type NewDocumentInput = {
  title: string;
  category: DocumentCategory;
  fileName: string;
  mimeType?: string;
  sizeBytes?: number;
  sourceUri: string;
};

type DocumentsContextValue = {
  documents: LocalDocument[];
  /** True until the stored documents have been read from the manifest. */
  isLoading: boolean;
  addDocument: (input: NewDocumentInput) => Promise<void>;
  deleteDocument: (id: string) => void;
  clearDocuments: () => void;
};

const DocumentsContext = createContext<DocumentsContextValue | null>(null);

let documentIdCounter = 0;

function createDocumentId(): string {
  documentIdCounter += 1;
  return `doc-${Date.now()}-${documentIdCounter}`;
}

function formatAddedAt(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

/**
 * Documents list backed by files copied into the app's document directory and a
 * JSON manifest beside them, so entries and their URIs survive reloads and restarts.
 */
export function DocumentsProvider({ children }: { children: ReactNode }) {
  const [documents, setDocuments] = useState<LocalDocument[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let active = true;

    void loadStoredDocuments().then((stored) => {
      if (!active) {
        return;
      }
      setDocuments(stored);
      setHydrated(true);
    });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) {
      return;
    }
    void saveStoredDocuments(documents);
  }, [documents, hydrated]);

  const addDocument = useCallback(async (input: NewDocumentInput) => {
    const id = createDocumentId();
    const { uri, sizeBytes } = await persistDocumentFile(
      id,
      input.sourceUri,
      input.fileName,
      input.mimeType,
    );

    const document: LocalDocument = {
      id,
      title: input.title,
      category: input.category,
      fileName: input.fileName,
      mimeType: input.mimeType,
      sizeBytes: sizeBytes ?? input.sizeBytes,
      uri,
      addedAt: formatAddedAt(new Date()),
    };

    setDocuments((prev) => [document, ...prev]);
  }, []);

  const deleteDocument = useCallback(
    (id: string) => {
      const target = documents.find((item) => item.id === id);
      if (target) {
        void deleteDocumentFile(target.uri);
      }
      setDocuments((prev) => prev.filter((item) => item.id !== id));
    },
    [documents],
  );

  const clearDocuments = useCallback(() => {
    documents.forEach((item) => {
      void deleteDocumentFile(item.uri);
    });
    setDocuments([]);
  }, [documents]);

  const value = useMemo<DocumentsContextValue>(
    () => ({ documents, isLoading: !hydrated, addDocument, deleteDocument, clearDocuments }),
    [documents, hydrated, addDocument, deleteDocument, clearDocuments],
  );

  return <DocumentsContext.Provider value={value}>{children}</DocumentsContext.Provider>;
}

/** Access the locally stored documents. Must be used inside a `DocumentsProvider`. */
export function useDocuments(): DocumentsContextValue {
  const context = useContext(DocumentsContext);

  if (!context) {
    throw new Error('useDocuments must be used within a DocumentsProvider');
  }

  return context;
}
