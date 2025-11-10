'use client';

import { useEffect, useState } from 'react';
import { HelpRequest, HelpRequestStatus } from '@frontdesk/shared';
import { subscribeToPendingHelpRequests, answerHelpRequest, getHistoricalRequests } from '@/lib/help-requests';
import { HelpRequestCard } from '@/components/HelpRequestCard';

type ViewMode = 'pending' | 'history';

/**
 * Main dashboard page for supervisors to view and answer help requests
 */
export default function DashboardPage() {
  const [helpRequests, setHelpRequests] = useState<HelpRequest[]>([]);
  const [historicalRequests, setHistoricalRequests] = useState<HelpRequest[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('pending');

  // Subscribe to pending requests
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    try {
      // Subscribe to real-time updates
      unsubscribe = subscribeToPendingHelpRequests((requests) => {
        setHelpRequests(requests);
        setIsLoading(false);
      });
    } catch (err) {
      console.error('Failed to subscribe to help requests:', err);
      setError('Failed to load help requests. Please check your Firebase configuration.');
      setIsLoading(false);
    }

    return () => {
      if (unsubscribe) {
        unsubscribe();
      }
    };
  }, []);

  // Load historical requests when switching to history view
  useEffect(() => {
    if (viewMode === 'history') {
      setIsLoading(true);
      getHistoricalRequests()
        .then((requests) => {
          setHistoricalRequests(requests);
          setIsLoading(false);
        })
        .catch((err) => {
          console.error('Failed to load historical requests:', err);
          setError('Failed to load historical requests.');
          setIsLoading(false);
        });
    }
  }, [viewMode]);

  const handleAnswer = async (
    requestId: string,
    answer: string,
    answeredBy: string
  ): Promise<void> => {
    await answerHelpRequest(requestId, answer, answeredBy);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Loading help requests...</p>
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

  const pendingRequests = helpRequests.filter(
    (req) => req.status === HelpRequestStatus.PENDING
  );
  const inProgressRequests = helpRequests.filter(
    (req) => req.status === HelpRequestStatus.IN_PROGRESS
  );

  const currentRequests = viewMode === 'pending' ? helpRequests : historicalRequests;

  return (
    <div className="space-y-8">
      {/* Stats Section */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-gray-600 text-sm font-medium">Pending Requests</h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">{pendingRequests.length}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-gray-600 text-sm font-medium">In Progress</h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">{inProgressRequests.length}</p>
        </div>
        <div className="bg-white rounded-lg shadow p-6 border border-gray-200">
          <h3 className="text-gray-600 text-sm font-medium">
            {viewMode === 'pending' ? 'Total Active' : 'Historical'}
          </h3>
          <p className="text-3xl font-bold text-gray-900 mt-2">
            {viewMode === 'pending' ? helpRequests.length : historicalRequests.length}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200">
        <nav className="-mb-px flex space-x-8">
          <button
            onClick={() => setViewMode('pending')}
            className={`${
              viewMode === 'pending'
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium transition-colors`}
          >
            Pending Requests
            {helpRequests.length > 0 && (
              <span className="ml-2 bg-primary-100 text-primary-600 py-0.5 px-2.5 rounded-full text-xs font-medium">
                {helpRequests.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setViewMode('history')}
            className={`${
              viewMode === 'history'
                ? 'border-primary-600 text-primary-600'
                : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
            } whitespace-nowrap border-b-2 py-4 px-1 text-sm font-medium transition-colors`}
          >
            History
            {historicalRequests.length > 0 && (
              <span className="ml-2 bg-gray-100 text-gray-600 py-0.5 px-2.5 rounded-full text-xs font-medium">
                {historicalRequests.length}
              </span>
            )}
          </button>
        </nav>
      </div>

      {/* Help Requests Section */}
      <div>
        <h2 className="text-xl font-bold text-gray-900 mb-4">
          {viewMode === 'pending' ? 'Help Requests Awaiting Response' : 'Historical Requests'}
        </h2>

        {currentRequests.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-12 text-center border border-gray-200">
            <svg
              className="mx-auto h-12 w-12 text-gray-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-gray-900">
              {viewMode === 'pending' ? 'No pending requests' : 'No historical requests'}
            </h3>
            <p className="mt-1 text-sm text-gray-500">
              {viewMode === 'pending'
                ? 'All help requests have been answered. Great job!'
                : 'No requests have been resolved yet.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {currentRequests.map((request) => (
              <HelpRequestCard
                key={request.id}
                request={request}
                onAnswer={handleAnswer}
                isHistorical={viewMode === 'history'}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
