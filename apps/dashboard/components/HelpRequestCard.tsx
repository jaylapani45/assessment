'use client';

import { HelpRequest, Priority } from '@frontdesk/shared';
import { formatDistanceToNow } from 'date-fns';
import { useState } from 'react';
import clsx from 'clsx';

interface HelpRequestCardProps {
  request: HelpRequest;
  onAnswer: (requestId: string, answer: string, answeredBy: string) => Promise<void>;
  isHistorical?: boolean;
}

/**
 * Card component displaying a single help request with answer interface
 */
export function HelpRequestCard({ request, onAnswer, isHistorical = false }: HelpRequestCardProps) {
  const [isAnswering, setIsAnswering] = useState(false);
  const [answer, setAnswer] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const getPriorityColor = (priority: Priority): string => {
    const colors = {
      [Priority.LOW]: 'bg-gray-100 text-gray-800',
      [Priority.MEDIUM]: 'bg-blue-100 text-blue-800',
      [Priority.HIGH]: 'bg-orange-100 text-orange-800',
      [Priority.URGENT]: 'bg-red-100 text-red-800',
    };
    return colors[priority];
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!answer.trim() || !supervisorName.trim()) return;

    setIsSubmitting(true);
    try {
      await onAnswer(request.id, answer, supervisorName);
      setIsAnswering(false);
      setAnswer('');
      setSupervisorName('');
    } catch (error) {
      console.error('Failed to submit answer:', error);
      alert('Failed to submit answer. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="bg-white rounded-lg shadow-md p-6 border border-gray-200 hover:shadow-lg transition-shadow">
      <div className="flex items-start justify-between mb-4">
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-2">
            <span
              className={clsx(
                'px-2 py-1 text-xs font-semibold rounded-full',
                getPriorityColor(request.priority)
              )}
            >
              {request.priority.toUpperCase()}
            </span>
            <span className="text-xs text-gray-500">
              {formatDistanceToNow(request.createdAt, { addSuffix: true })}
            </span>
          </div>
          {request.customerId && (
            <p className="text-xs text-gray-600 mb-2">Customer: {request.customerId}</p>
          )}
        </div>
      </div>

      <div className="mb-4">
        <h3 className="text-sm font-semibold text-gray-700 mb-2">Question:</h3>
        <p className="text-gray-900">{request.question}</p>
      </div>

      {request.context && (
        <div className="mb-4 p-3 bg-gray-50 rounded-md">
          <h4 className="text-xs font-semibold text-gray-700 mb-1">Context:</h4>
          <p className="text-sm text-gray-600">{request.context}</p>
        </div>
      )}

      {isHistorical ? (
        <div className="space-y-3">
          <div className="p-3 bg-green-50 rounded-md border border-green-200">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold text-green-800">Answer:</h4>
              <span className="text-xs text-green-700">
                {request.status === 'answered' ? 'Answered' : 'Resolved'}
              </span>
            </div>
            {request.answer ? (
              <>
                <p className="text-sm text-green-900 mb-2">{request.answer}</p>
                {request.answeredBy && (
                  <p className="text-xs text-green-700">
                    Answered by: <span className="font-medium">{request.answeredBy}</span>
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-gray-600 italic">No answer provided (timeout)</p>
            )}
          </div>
        </div>
      ) : !isAnswering ? (
        <button
          onClick={() => setIsAnswering(true)}
          className="w-full bg-primary-600 text-white py-2 px-4 rounded-md hover:bg-primary-700 transition-colors font-medium"
        >
          Answer This Request
        </button>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="supervisor-name" className="block text-sm font-medium text-gray-700 mb-1">
              Your Name
            </label>
            <input
              id="supervisor-name"
              type="text"
              value={supervisorName}
              onChange={(e) => setSupervisorName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              placeholder="Enter your name"
              required
            />
          </div>

          <div>
            <label htmlFor="answer" className="block text-sm font-medium text-gray-700 mb-1">
              Your Answer
            </label>
            <textarea
              id="answer"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              rows={4}
              className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
              placeholder="Provide a clear, helpful answer..."
              required
            />
          </div>

          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex-1 bg-green-600 text-white py-2 px-4 rounded-md hover:bg-green-700 transition-colors font-medium disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {isSubmitting ? 'Submitting...' : 'Submit Answer'}
            </button>
            <button
              type="button"
              onClick={() => setIsAnswering(false)}
              disabled={isSubmitting}
              className="px-4 py-2 border border-gray-300 rounded-md hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
