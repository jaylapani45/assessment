'use client';

import { useEffect, useState } from 'react';
import { KnowledgeBaseEntry } from '@frontdesk/shared';
import { getKnowledgeBaseEntries } from '@/lib/knowledge-base';
import { formatDistanceToNow } from 'date-fns';

/**
 * Knowledge Base page showing learned answers from supervisor responses
 */
export default function KnowledgeBasePage() {
  const [entries, setEntries] = useState<KnowledgeBaseEntry[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadKnowledgeBase();
  }, []);

  const loadKnowledgeBase = async () => {
    try {
      setIsLoading(true);
      const kbEntries = await getKnowledgeBaseEntries();
      setEntries(kbEntries);
      setError(null);
    } catch (err) {
      console.error('Failed to load knowledge base:', err);
      setError('Failed to load knowledge base entries.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading knowledge base...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 rounded-lg p-6">
        <h2 className="text-red-800 font-semibold mb-2">Error</h2>
        <p className="text-red-700">{error}</p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Knowledge Base</h1>
          <p className="text-gray-600 mt-1">
            Learned answers from supervisor responses. These are used to answer future questions
            automatically.
          </p>
        </div>
        <button
          onClick={loadKnowledgeBase}
          className="px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 transition-colors"
        >
          Refresh
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-gray-600 text-sm font-medium">Total Entries</h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">{entries.length}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-gray-600 text-sm font-medium">Total Usage</h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">
            {entries.reduce((sum, e) => sum + e.usageCount, 0)}
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-gray-600 text-sm font-medium">Avg Confidence</h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">
            {entries.length > 0
              ? Math.round((entries.reduce((sum, e) => sum + e.confidence, 0) / entries.length) * 100)
              : 0}
            %
          </p>
        </div>
      </div>

      {/* Entries */}
      <div>
        {entries.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center border border-gray-200">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"
              />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">No learned answers yet</h3>
            <p className="mt-1 text-sm text-gray-500">
              When supervisors answer questions, they will automatically be added to the knowledge
              base.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6">
            {entries.map((entry) => (
              <div
                key={entry.id}
                className="bg-white rounded-lg shadow-md p-6 border border-gray-200 hover:shadow-lg transition-shadow"
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <span className="px-2 py-1 text-xs font-semibold rounded-full bg-blue-100 text-blue-800">
                        Confidence: {Math.round(entry.confidence * 100)}%
                      </span>
                      <span className="px-2 py-1 text-xs font-semibold rounded-full bg-green-100 text-green-800">
                        Used {entry.usageCount} times
                      </span>
                      {entry.category && (
                        <span className="px-2 py-1 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">
                          {entry.category}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-500">
                      Added {formatDistanceToNow(entry.createdAt, { addSuffix: true })}
                      {entry.lastUsedAt &&
                        ` • Last used ${formatDistanceToNow(entry.lastUsedAt, { addSuffix: true })}`}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-700 mb-1">Question:</h3>
                    <p className="text-gray-900">{entry.question}</p>
                  </div>

                  <div className="p-3 bg-green-50 rounded-md border border-green-200">
                    <h4 className="text-xs font-semibold text-green-800 mb-1">Answer:</h4>
                    <p className="text-sm text-green-900">{entry.answer}</p>
                  </div>

                  {entry.keywords && entry.keywords.length > 0 && (
                    <div>
                      <h4 className="text-xs font-semibold text-gray-700 mb-2">Keywords:</h4>
                      <div className="flex flex-wrap gap-2">
                        {entry.keywords.map((keyword, idx) => (
                          <span
                            key={idx}
                            className="px-2 py-1 text-xs bg-gray-100 text-gray-700 rounded"
                          >
                            {keyword}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
