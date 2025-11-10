'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  LiveKitRoom,
  ControlBar,
  RoomAudioRenderer,
  useVoiceAssistant,
  BarVisualizer,
  useRoomContext,
  useLocalParticipant,
} from '@livekit/components-react';
// Note: LiveKit component styles can be added here or in global CSS.
// If you have the separate `@livekit/components-styles` package installed,
// uncomment the line below to include the default styles:
// import '@livekit/components-styles';

export default function VoiceClientPage() {
  const [token, setToken] = useState('');
  const [roomName, setRoomName] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [isConnecting, setIsConnecting] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [transcriptType, setTranscriptType] = useState<'user' | 'ai' | null>(null);

  // Memoized callbacks to prevent re-renders
  const handleTranscriptChange = useCallback((text: string) => {
    setLiveTranscript(text);
  }, []);

  const handleTranscriptTypeChange = useCallback((type: 'user' | 'ai' | null) => {
    setTranscriptType(type);
  }, []);

  const handleConnect = async () => {
    setIsConnecting(true);

    try {
      // Get token from API
      const response = await fetch('/api/voice/token');
      const data = await response.json();

      if (data.token) {
        setToken(data.token);
        setRoomName(data.roomName);
        setServerUrl(data.url);
        setIsConnected(true);
        // Try to unlock audio on user gesture (some browsers require a gesture
        // to allow programmatic audio playback). This warms up AudioContext
        // and speechSynthesis voices so TTS is more reliable later.
        try {
          if (typeof window !== 'undefined') {
            try {
              const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
              if (AC) {
                const ctx = new AC();
                ctx.resume().then(() => console.log('AudioContext resumed'));
              }
            } catch (e) {
              console.log('AudioContext resume failed:', e);
            }

            if (window.speechSynthesis) {
              const voices = window.speechSynthesis.getVoices();
              console.log('speechSynthesis voices (initial):', voices.length);
              // Attach onvoiceschanged to log when voices load
              window.speechSynthesis.onvoiceschanged = () => {
                console.log('speechSynthesis voices changed:', window.speechSynthesis.getVoices().length);
              };
            }
          }
        } catch (e) {
          console.log('Audio unlock check failed:', e);
        }
      } else {
        console.error('Failed to get token:', data.error);
        alert('Failed to connect. Please try again.');
      }
    } catch (error) {
      console.error('Error connecting:', error);
      alert('Failed to connect. Please try again.');
    } finally {
      setIsConnecting(false);
    }
  };

  const handleDisconnect = () => {
    setToken('');
    setRoomName('');
    setServerUrl('');
    setIsConnected(false);
    setLiveTranscript('');
    setTranscriptType(null);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-purple-50 to-pink-50">
      {/* Header */}
      <div className="bg-white shadow-sm border-b">
        <div className="max-w-4xl mx-auto px-4 py-4 flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Bella&apos;s Beauty Salon</h1>
            <p className="text-sm text-gray-600">Voice Assistant - Speak with our AI</p>
          </div>
          <Link
            href="/"
            className="text-sm text-purple-600 hover:text-purple-700 underline"
          >
            Supervisor Dashboard →
          </Link>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-4xl mx-auto px-4 py-12">
        {!isConnected ? (
          // Connection Screen
          <div className="bg-white rounded-lg shadow-lg p-12 text-center">
            <div className="mb-8">
              <div className="w-24 h-24 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg
                  className="w-12 h-12 text-purple-600"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z"
                  />
                </svg>
              </div>
              <h2 className="text-3xl font-bold text-gray-900 mb-2">
                Voice Assistant Ready
              </h2>
              <p className="text-gray-600 text-lg">
                Click the button below to start talking with our AI assistant
              </p>
            </div>

            <button
              onClick={handleConnect}
              disabled={isConnecting}
              className="px-8 py-4 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-300 disabled:cursor-not-allowed transition-colors font-semibold text-lg shadow-lg"
            >
              {isConnecting ? 'Connecting...' : 'Start Voice Call'}
            </button>

            <div className="mt-12 bg-blue-50 border border-blue-200 rounded-lg p-6 text-left">
              <h3 className="font-semibold text-blue-900 mb-3 text-lg">
                Before you start:
              </h3>
              <ul className="text-sm text-blue-800 space-y-2">
                <li className="flex items-start">
                  <span className="mr-2">🎤</span>
                  <span>Make sure your microphone is connected and working</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">🔊</span>
                  <span>Your browser will ask for microphone permission - please allow it</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">🔴</span>
                  <span><strong>After connecting, click the microphone button to unmute before speaking</strong></span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">💬</span>
                  <span>Speak clearly and naturally - the AI will understand you</span>
                </li>
                <li className="flex items-start">
                  <span className="mr-2">🤖</span>
                  <span>The AI knows about services, pricing, hours, and appointments</span>
                </li>
              </ul>
            </div>

            <div className="mt-6 bg-yellow-50 border border-yellow-200 rounded-lg p-4">
              <p className="text-sm text-yellow-800">
                <strong>Note:</strong> For best voice recognition, use Chrome or Edge browser.
                Speech recognition uses your browser&apos;s built-in capabilities.
              </p>
            </div>
          </div>
        ) : (
          // Voice Room - Simple Interface
          <div className="max-w-3xl mx-auto">
            <div className="bg-white rounded-lg shadow-lg overflow-hidden">
              {/* Header */}
              <div className="bg-gradient-to-r from-purple-600 to-pink-600 text-white p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-2xl font-bold mb-1">Voice Call Active</h2>
                    <p className="text-sm text-purple-100">
                      Room: {roomName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
                    <span className="text-sm font-medium">Connected</span>
                  </div>
                </div>
              </div>

              <div className="p-8">
                <LiveKitRoom
                  token={token}
                  serverUrl={serverUrl}
                  connect={true}
                  audio={false}
                  video={false}
                  onDisconnected={handleDisconnect}
                  onConnected={() => {
                    console.log('Connected to LiveKit room - microphone starts MUTED');
                  }}
                  className="livekit-room"
                >
                  <VoiceAssistantContent
                    onTranscriptChange={handleTranscriptChange}
                    onTranscriptTypeChange={handleTranscriptTypeChange}
                    onDisconnect={handleDisconnect}
                  />
                </LiveKitRoom>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// Voice Assistant Content Component
function VoiceAssistantContent({
  onTranscriptChange,
  onTranscriptTypeChange,
  onDisconnect,
}: {
  onTranscriptChange: (text: string) => void;
  onTranscriptTypeChange: (type: 'user' | 'ai' | null) => void;
  onDisconnect: () => void;
}) {
  const room = useRoomContext();
  const [roomState, setRoomState] = useState<string>('connecting');

  useEffect(() => {
    if (!room) return;

    const handleStateChange = () => {
      setRoomState(room.state);
      console.log('Room state:', room.state);
    };

    room.on('connectionStateChanged', handleStateChange);
    handleStateChange(); // Initial state

    return () => {
      room.off('connectionStateChanged', handleStateChange);
    };
  }, [room]);

  return (
    <div className="space-y-6">
      {/* Voice Visualizer */}
      <div className="bg-gradient-to-br from-purple-50 to-pink-50 rounded-lg p-8">
        <VoiceVisualizerWrapper
          onTranscriptChange={onTranscriptChange}
          onTranscriptTypeChange={onTranscriptTypeChange}
          roomState={roomState}
        />
      </div>

      {/* Live Transcript Display - YouTube style */}
      <TranscriptDisplay />

      {/* Controls */}
      <div className="flex justify-center gap-4">
        <ControlBar
          variation="minimal"
          controls={{
            microphone: true,
            screenShare: false,
            camera: false,
            chat: false,
            leave: false,
          }}
        />
      </div>

      <button
        onClick={onDisconnect}
        className="w-full px-6 py-3 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold text-lg shadow-lg"
      >
        End Call
      </button>

      <RoomAudioRenderer />

      {/* Tips */}
      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="font-semibold text-blue-900 mb-2 text-sm">
          How it works:
        </h4>
        <ul className="text-xs text-blue-800 space-y-1">
          <li>🎤 <strong>IMPORTANT:</strong> Click the microphone button below to unmute and start talking</li>
          <li>📝 Your words appear in real-time as you speak</li>
          <li>🤔 AI processes your question (blue dots)</li>
          <li>🔊 AI responds with a male voice (consistent across all responses)</li>
          <li>💬 You see the AI&apos;s response text while it speaks</li>
          <li>🔁 Conversation continues - just unmute and speak again</li>
          <li>🌐 Best experience in Chrome or Edge browser</li>
        </ul>
      </div>
    </div>
  );
}

// Transcript Display Component with Speech Recognition
function TranscriptDisplay() {
  const [liveTranscript, setLiveTranscript] = useState('');
  const [transcriptType, setTranscriptType] = useState<'user' | 'ai' | null>(null);
  const { localParticipant } = useLocalParticipant();
  const [recognition, setRecognition] = useState<any>(null);
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [synthesis, setSynthesis] = useState<SpeechSynthesis | null>(null);
  const [ttsMethod, setTtsMethod] = useState<'server' | 'browser' | null>(null);
  const [isOnHold, setIsOnHold] = useState(false);
  const room = useRoomContext();

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window === 'undefined') return;

    // Check if browser supports Speech Recognition
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      console.error('Speech Recognition not supported in this browser');
      return;
    }

    const recognitionInstance = new SpeechRecognition();
    recognitionInstance.continuous = true; // Keep listening
    recognitionInstance.interimResults = true; // Get results while speaking
    recognitionInstance.lang = 'en-US';

    recognitionInstance.onresult = (event: any) => {
      let interimTranscript = '';
      let finalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript + ' ';
        } else {
          interimTranscript += transcript;
        }
      }

      // Show interim results (live transcription)
      if (interimTranscript) {
        setLiveTranscript(interimTranscript);
        setTranscriptType('user');
        console.log('Transcribing:', interimTranscript);
      }

      // When user finishes speaking a phrase
      if (finalTranscript) {
        console.log('Final transcript:', finalTranscript);
        // Send to AI for processing
        processUserSpeech(finalTranscript.trim());
      }
    };

    recognitionInstance.onerror = (event: any) => {
      console.error('Speech recognition error:', event.error);
      if (event.error === 'no-speech') {
        // No speech detected, this is normal
        console.log('No speech detected yet...');
      }
    };

    recognitionInstance.onend = () => {
      console.log('Speech recognition ended');
      // Restart if still supposed to be listening
      if (isListening) {
        try {
          recognitionInstance.start();
          console.log('Restarting speech recognition...');
        } catch (e) {
          console.log('Could not restart:', e);
        }
      }
    };

    setRecognition(recognitionInstance);

    return () => {
      if (recognitionInstance) {
        recognitionInstance.stop();
      }
    };
  }, []);

  // Initialize Speech Synthesis for AI responses
  useEffect(() => {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      console.log('Initializing speechSynthesis...');
      setSynthesis(window.speechSynthesis);

      // Force load voices (some browsers need this)
      const loadVoices = () => {
        const voices = window.speechSynthesis.getVoices();
        console.log('Available voices:', voices.length, voices.map(v => v.name));
      };

      // Load immediately
      loadVoices();

      // Also listen for when voices change (async in some browsers)
      if (window.speechSynthesis.onvoiceschanged !== undefined) {
        window.speechSynthesis.onvoiceschanged = loadVoices;
      }
    } else {
      console.error('speechSynthesis not available in this browser!');
    }
  }, []);

  // Process user speech and get AI response
  const processUserSpeech = async (text: string) => {
    if (!text || isProcessing) return;

    console.log('Processing user speech:', text);
    setIsProcessing(true);

    // Stop listening while processing
    if (recognition) {
      try {
        recognition.stop();
      } catch (e) {
        console.log('Recognition already stopped');
      }
    }

    // Show user's final text briefly
    setLiveTranscript(text);
    setTranscriptType('user');

    setTimeout(async () => {
      try {
        // Clear user text
        setLiveTranscript('');

        // Call voice agent API
        const sessionId = room?.name || `session-${Date.now()}`;
        console.log('Sending to AI:', { sessionId, text });

        const response = await fetch('/api/voice/process', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            sessionId,
            text,
            customerId: 'web-user',
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to get AI response');
        }

        const data = await response.json();
        const aiResponse = data.response;
        const audioBase64 = data.audioBase64 || null;

        console.log('AI Response:', aiResponse, 'audioBase64:', !!audioBase64);

        // Show AI's response text
        setLiveTranscript(aiResponse);
        setTranscriptType('ai');

        // If server returned audio, prefer playing it (TypeScript agent TTS)
        if (audioBase64) {
          setTtsMethod('server');
          try {
            // Create an audio element with base64 mp3 and play it
            const audio = new Audio(`data:audio/mpeg;base64,${audioBase64}`);
            audio.volume = 1.0;

            audio.onended = () => {
              console.log('AI audio playback finished');
              setTimeout(() => {
                setLiveTranscript('');
                setTranscriptType(null);
                setIsProcessing(false);
                setTtsMethod(null);

                // Resume listening
                if (recognition && isListening) {
                  try {
                    recognition.start();
                    console.log('Resumed listening');
                  } catch (e) {
                    console.log('Could not resume:', e);
                  }
                }
              }, 300);
            };

            audio.onerror = (ev) => {
              console.error('Audio playback error', ev);
              setIsProcessing(false);
              setTtsMethod(null);
            };

            // Play
            await audio.play();
            console.log('Playing server TTS audio...');
          } catch (e) {
            console.error('Failed to play server audio:', e);
            setIsProcessing(false);
            setTtsMethod(null);
          }

        } else {
          // Fallback to browser speechSynthesis
          // Try to use synthesis from state, or fall back to window.speechSynthesis
          const speechSynth = synthesis || (typeof window !== 'undefined' ? window.speechSynthesis : null);

          if (speechSynth) {
            setTtsMethod('browser');
            console.log('Using browser TTS fallback for:', aiResponse.substring(0, 50));

            try {
              // Cancel any ongoing speech
              speechSynth.cancel();

              // Small delay to ensure cancel completes
              await new Promise(resolve => setTimeout(resolve, 100));
            } catch (_) {
              console.log('Could not cancel previous speech');
            }

            const utterance = new SpeechSynthesisUtterance(aiResponse);
            utterance.lang = 'en-US';
            utterance.rate = 1.0;
            utterance.pitch = 1.0;
            utterance.volume = 1.0;

            // Get available voices and prefer a male voice for consistency
            const voices = speechSynth.getVoices();
            console.log('Available voices for TTS:', voices.length);

            if (voices.length > 0) {
              // Try to find a male English voice for consistency
              const preferredVoice = voices.find(v =>
                v.lang.startsWith('en') && !v.name.toLowerCase().includes('female') &&
                (v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david') || v.name.toLowerCase().includes('james'))
              ) || voices.find(v => v.lang.startsWith('en-US')) || voices.find(v => v.lang.startsWith('en'));

              if (preferredVoice) {
                utterance.voice = preferredVoice;
                console.log('Using voice:', preferredVoice.name);
              }
            }

            utterance.onstart = () => {
              console.log('Browser TTS started speaking');
            };

            utterance.onend = () => {
              console.log('AI finished speaking (browser TTS)');
              setTimeout(() => {
                setLiveTranscript('');
                setTranscriptType(null);
                setIsProcessing(false);
                setTtsMethod(null);
                if (recognition && isListening) {
                  try { recognition.start(); } catch (e) { console.log('Could not resume:', e); }
                }
              }, 1000);
            };

            utterance.onerror = (event: any) => {
              console.error('Speech synthesis error:', event.error, event);
              // Still clear the UI even on error
              setTimeout(() => {
                setLiveTranscript('');
                setTranscriptType(null);
                setIsProcessing(false);
                setTtsMethod(null);
                if (recognition && isListening) {
                  try { recognition.start(); } catch (e) { console.log('Could not resume:', e); }
                }
              }, 1500);
            };

            // Speak the text
            speechSynth.speak(utterance);
            console.log('Browser TTS: Speaking...', {
              text: aiResponse.substring(0, 50) + '...',
              voicesAvailable: voices.length,
              selectedVoice: utterance.voice?.name || 'default'
            });
          } else {
            // No TTS available at all - just show text for a bit
            console.warn('No TTS available (no server audio, no browser synthesis)');
            console.warn('window.speechSynthesis:', typeof window !== 'undefined' ? window.speechSynthesis : 'undefined');
            setTimeout(() => {
              setLiveTranscript('');
              setTranscriptType(null);
              setIsProcessing(false);
              setTtsMethod(null);
              if (recognition && isListening) {
                try { recognition.start(); } catch (e) { console.log('Could not resume:', e); }
              }
            }, 3000); // Show text longer if no audio
          }
        }
      } catch (error) {
        console.error('Error processing speech:', error);
        setLiveTranscript('Sorry, I had trouble processing that.');
        setTranscriptType('ai');

        setTimeout(() => {
          setLiveTranscript('');
          setTranscriptType(null);
          setIsProcessing(false);

          // Resume listening
          if (recognition && isListening) {
            try {
              recognition.start();
            } catch (e) {
              console.log('Could not resume:', e);
            }
          }
        }, 2000);
      }
    }, 1500); // Show user's text for 1.5 seconds before processing
  };

  // Poll for hold status and supervisor responses
  useEffect(() => {
    if (!room) return;

    const sessionId = room.name || `session-${Date.now()}`;
    let pollInterval: NodeJS.Timeout;

    const checkHoldStatus = async () => {
      try {
        const response = await fetch(`/api/voice/status?sessionId=${sessionId}`);
        if (response.ok) {
          const data = await response.json();
          console.log('📡 Poll response:', data);

          // Update hold status
          if (data.isOnHold !== isOnHold) {
            console.log(`🔄 Hold status changed: ${isOnHold} → ${data.isOnHold}`);
            setIsOnHold(data.isOnHold);

            if (data.isOnHold) {
              console.log('🔴 USER PUT ON HOLD - Muting microphone');
              // Auto-mute when put on hold
              if (localParticipant) {
                const audioTrack = Array.from(localParticipant.audioTrackPublications.values())[0];
                if (audioTrack && !audioTrack.isMuted) {
                  localParticipant.setMicrophoneEnabled(false);
                }
              }
            } else if (isOnHold && !data.isOnHold) {
              console.log('✅ HOLD ENDED - Unmuting microphone');
              // Auto-unmute when hold ends
              if (localParticipant) {
                localParticipant.setMicrophoneEnabled(true);
              }
            }
          }

          // Check for supervisor answer
          if (data.supervisorAnswer) {
            console.log('📨 SUPERVISOR ANSWER RECEIVED:', data.supervisorAnswer);
            setIsOnHold(false);
            setIsProcessing(true);

            // Speak the answer immediately
            setLiveTranscript(data.supervisorAnswer);
            setTranscriptType('ai');

            // Play audio immediately
            if (data.audioBase64) {
              setTtsMethod('server');
              const audio = new Audio(`data:audio/mpeg;base64,${data.audioBase64}`);
              audio.volume = 1.0;
              audio.onended = () => {
                setTimeout(() => {
                  setLiveTranscript('');
                  setTranscriptType(null);
                  setIsProcessing(false);
                  setTtsMethod(null);
                  // Unmute mic after answer
                  if (localParticipant) {
                    localParticipant.setMicrophoneEnabled(true);
                  }
                }, 1000);
              };
              audio.play();
            } else if (window.speechSynthesis) {
              setTtsMethod('browser');
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(data.supervisorAnswer);
              utterance.lang = 'en-US';
              const voices = window.speechSynthesis.getVoices();
              if (voices.length > 0) {
                const preferredVoice = voices.find(v =>
                  v.lang.startsWith('en') && !v.name.toLowerCase().includes('female') &&
                  (v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david'))
                ) || voices.find(v => v.lang.startsWith('en-US'));
                if (preferredVoice) utterance.voice = preferredVoice;
              }
              utterance.onend = () => {
                setTimeout(() => {
                  setLiveTranscript('');
                  setTranscriptType(null);
                  setIsProcessing(false);
                  setTtsMethod(null);
                  // Unmute mic after answer
                  if (localParticipant) {
                    localParticipant.setMicrophoneEnabled(true);
                  }
                }, 1000);
              };
              window.speechSynthesis.speak(utterance);
            }
          }

          // Check for timeout message
          if (data.timeoutMessage) {
            console.log('⏱️ TIMEOUT MESSAGE:', data.timeoutMessage);
            setIsOnHold(false);
            setIsProcessing(true);

            // Speak timeout message
            setLiveTranscript(data.timeoutMessage);
            setTranscriptType('ai');

            // Play timeout message
            if (window.speechSynthesis) {
              window.speechSynthesis.cancel();
              const utterance = new SpeechSynthesisUtterance(data.timeoutMessage);
              utterance.lang = 'en-US';
              utterance.onend = () => {
                setTimeout(() => {
                  setLiveTranscript('');
                  setTranscriptType(null);
                  setIsProcessing(false);
                  // Unmute mic after message
                  if (localParticipant) {
                    localParticipant.setMicrophoneEnabled(true);
                  }
                }, 1000);
              };
              window.speechSynthesis.speak(utterance);
            }
          }
        }
      } catch (error) {
        console.error('Error checking hold status:', error);
      }
    };

    // Poll every 2 seconds
    pollInterval = setInterval(checkHoldStatus, 2000);
    checkHoldStatus(); // Initial check

    return () => {
      if (pollInterval) clearInterval(pollInterval);
    };
  }, [room, localParticipant, isOnHold]);

  // Get welcome greeting when first connected
  useEffect(() => {
    if (!localParticipant || !room) return;

    let hasGreeted = false;
    let isGreeting = false;

    const greetUser = async () => {
      if (hasGreeted || isGreeting) return;
      hasGreeted = true;
      isGreeting = true;

      console.log('Sending initial greeting request...');

      // Small delay to ensure everything is connected
      setTimeout(async () => {
        try {
          const sessionId = room.name || `session-${Date.now()}`;
          const response = await fetch('/api/voice/process', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              sessionId,
              text: '__INIT__', // Special marker for initialization
              customerId: 'web-user',
            }),
          });

          if (response.ok) {
            const data = await response.json();
            const greeting = data.response;
            const audioBase64 = data.audioBase64;

            console.log('Received greeting:', greeting, 'Has audio:', !!audioBase64);

            // Show greeting text
            setLiveTranscript(greeting);
            setTranscriptType('ai');

            // Play greeting audio - ONLY ONE METHOD
            if (audioBase64) {
              console.log('Playing server TTS greeting (male voice)');
              setTtsMethod('server');
              const audio = new Audio(`data:audio/mpeg;base64,${audioBase64}`);
              audio.volume = 1.0;
              audio.onended = () => {
                console.log('Greeting audio finished');
                setTimeout(() => {
                  setLiveTranscript('');
                  setTranscriptType(null);
                  setTtsMethod(null);
                  isGreeting = false;
                }, 1000);
              };
              audio.onerror = (err) => {
                console.error('Greeting audio error:', err);
                isGreeting = false;
              };
              await audio.play();
            } else if (window.speechSynthesis) {
              console.log('Playing browser TTS greeting (male voice fallback)');
              setTtsMethod('browser');

              // Cancel any existing speech first
              window.speechSynthesis.cancel();

              const utterance = new SpeechSynthesisUtterance(greeting);
              utterance.lang = 'en-US';
              utterance.rate = 1.0;
              utterance.pitch = 1.0;
              utterance.volume = 1.0;

              // Use same voice selection logic as regular responses
              const voices = window.speechSynthesis.getVoices();
              if (voices.length > 0) {
                const preferredVoice = voices.find(v =>
                  v.lang.startsWith('en') && !v.name.toLowerCase().includes('female') &&
                  (v.name.toLowerCase().includes('male') || v.name.toLowerCase().includes('david') || v.name.toLowerCase().includes('james'))
                ) || voices.find(v => v.lang.startsWith('en-US')) || voices.find(v => v.lang.startsWith('en'));

                if (preferredVoice) {
                  utterance.voice = preferredVoice;
                  console.log('Greeting using voice:', preferredVoice.name);
                }
              }

              utterance.onend = () => {
                console.log('Greeting speech finished');
                setTimeout(() => {
                  setLiveTranscript('');
                  setTranscriptType(null);
                  setTtsMethod(null);
                  isGreeting = false;
                }, 1000);
              };

              utterance.onerror = (err) => {
                console.error('Greeting speech error:', err);
                isGreeting = false;
              };

              window.speechSynthesis.speak(utterance);
            } else {
              console.log('No TTS available, showing greeting text only');
              setTimeout(() => {
                setLiveTranscript('');
                setTranscriptType(null);
                isGreeting = false;
              }, 3000);
            }
          }
        } catch (error) {
          console.error('Failed to get greeting:', error);
          isGreeting = false;
        }
      }, 1500); // Increased delay slightly for better stability
    };

    greetUser();
  }, [localParticipant, room]);

  // Monitor microphone state and start/stop recognition
  useEffect(() => {
    if (!localParticipant || !recognition) return;

    // Listen for audio track events
    const handleTrackMuted = (publication: any) => {
      if (publication.kind === 'audio') {
        console.log('Microphone muted - stopping speech recognition');
        setIsListening(false);
        try {
          recognition.stop();
        } catch (e) {
          console.log('Recognition already stopped');
        }
        // Clear transcript when not speaking
        setLiveTranscript('');
        setTranscriptType(null);
      }
    };

    const handleTrackUnmuted = (publication: any) => {
      if (publication.kind === 'audio') {
        console.log('Microphone unmuted - starting speech recognition');
        setIsListening(true);
        setTranscriptType('user');
        try {
          recognition.start();
          console.log('Speech recognition started!');
        } catch (e) {
          console.log('Recognition already started or starting');
        }
      }
    };

    localParticipant.on('trackMuted', handleTrackMuted);
    localParticipant.on('trackUnmuted', handleTrackUnmuted);

    // Check initial state after a small delay to ensure everything is initialized
    // Microphone starts MUTED by default - user must click unmute button
    const checkInitialState = setTimeout(() => {
      const audioTrack = Array.from(localParticipant.audioTrackPublications.values())[0];
      console.log('Checking initial microphone state:', {
        hasAudioTrack: !!audioTrack,
        isMuted: audioTrack?.isMuted
      });

      // Don't auto-start - mic should be muted by default
      console.log('Microphone starts MUTED - user must click unmute button to start talking');
    }, 1000); // 1 second delay to ensure LiveKit is fully connected

    return () => {
      clearTimeout(checkInitialState);
      localParticipant.off('trackMuted', handleTrackMuted);
      localParticipant.off('trackUnmuted', handleTrackUnmuted);
    };
  }, [localParticipant, recognition]);

  return (
    <div className="min-h-[120px] bg-gray-50 rounded-lg p-6 border-2 border-dashed border-gray-300 relative">
      {/* ON HOLD Indicator */}
      {isOnHold && (
        <div className="absolute top-2 right-2 bg-red-600 text-white px-4 py-2 rounded-full font-bold text-sm animate-pulse flex items-center gap-2">
          <span className="w-3 h-3 bg-white rounded-full"></span>
          ON HOLD
        </div>
      )}

      {!recognition && (
        <div className="bg-yellow-50 border border-yellow-300 rounded p-3 mb-3">
          <p className="text-sm text-yellow-800">
            ⚠️ Speech recognition not available. Please use Chrome or Edge browser for voice features.
          </p>
        </div>
      )}

      {isProcessing && !liveTranscript && (
        <div className="flex items-center justify-center h-full">
          <div className="flex items-center gap-3">
            <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
            <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
            <div className="w-2 h-2 bg-blue-600 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
            <span className="text-sm text-blue-600 font-medium ml-2">AI is thinking...</span>
          </div>
        </div>
      )}

      {liveTranscript && !isProcessing ? (
        <div className="space-y-2">
          <div className="flex items-center gap-2 mb-3">
            {transcriptType === 'user' ? (
              <>
                <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center animate-pulse">
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-purple-600">You&apos;re saying:</span>
                <span className="text-xs text-green-600 font-medium">● LIVE</span>
              </>
            ) : (
              <>
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-500 flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                    <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-pink-600">AI is saying:</span>
              </>
            )}
          </div>
          <p className="text-lg text-gray-800 leading-relaxed">
            &quot;{liveTranscript}&quot;
          </p>
        </div>
      ) : !isProcessing ? (
        <div className="flex flex-col items-center justify-center h-full text-gray-400">
          <svg className="w-12 h-12 mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
          </svg>
          <p className="text-sm font-medium">
            {isListening ? 'Listening... start speaking!' : '👆 Click the microphone button above to unmute and start talking'}
          </p>
          {recognition && isListening && (
            <p className="text-xs text-green-600 mt-2">🎤 Speech recognition active - speak now!</p>
          )}
          {!isListening && (
            <p className="text-xs text-orange-600 mt-2">🔴 Microphone is muted - click the mic button to unmute</p>
          )}
        </div>
      ) : null}

      {liveTranscript && isProcessing && (
        <div className="space-y-2">
          <div className="flex items-center gap-2 mb-3">
            {transcriptType === 'user' ? (
              <>
                <div className="w-8 h-8 rounded-full bg-purple-600 flex items-center justify-center">
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-purple-600">You said:</span>
              </>
            ) : (
              <>
                <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-500 flex items-center justify-center animate-pulse">
                  <svg className="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                    <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z" />
                  </svg>
                </div>
                <span className="text-sm font-semibold text-pink-600">AI is saying:</span>
                <span className="text-xs text-pink-600 font-medium">🔊 SPEAKING</span>
                {ttsMethod && (
                  <span className="text-xs px-2 py-1 rounded-full bg-blue-100 text-blue-700 font-medium">
                    {ttsMethod === 'server' ? '🎵 OpenAI TTS' : '🌐 Browser TTS'}
                  </span>
                )}
              </>
            )}
          </div>
          <p className="text-lg text-gray-800 leading-relaxed">
            &quot;{liveTranscript}&quot;
          </p>
        </div>
      )}
    </div>
  );
}

// Wrapper component for voice visualizer
function VoiceVisualizerWrapper({
  onTranscriptChange,
  onTranscriptTypeChange,
  roomState,
}: {
  onTranscriptChange: (text: string) => void;
  onTranscriptTypeChange: (type: 'user' | 'ai' | null) => void;
  roomState: string;
}) {
  const { localParticipant } = useLocalParticipant();
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [currentState, setCurrentState] = useState<'idle' | 'listening' | 'speaking'>('idle');

  // Monitor local participant audio
  useEffect(() => {
    if (!localParticipant) return;

    const handleTrackMuted = (publication: any) => {
      if (publication.kind === 'audio' && publication.source === 'microphone') {
        setIsUserSpeaking(false);
        setCurrentState('idle');
      }
    };

    const handleTrackUnmuted = (publication: any) => {
      if (publication.kind === 'audio' && publication.source === 'microphone') {
        setIsUserSpeaking(true);
        setCurrentState('listening');
      }
    };

    localParticipant.on('trackMuted', handleTrackMuted);
    localParticipant.on('trackUnmuted', handleTrackUnmuted);

    // Check initial state
    const audioTrack = Array.from(localParticipant.audioTrackPublications.values())[0];
    if (audioTrack && !audioTrack.isMuted) {
      setIsUserSpeaking(true);
      setCurrentState('listening');
    }

    return () => {
      localParticipant.off('trackMuted', handleTrackMuted);
      localParticipant.off('trackUnmuted', handleTrackUnmuted);
    };
  }, [localParticipant]);

  // Update transcript based on speaking state
  useEffect(() => {
    if (currentState === 'listening') {
      onTranscriptChange('Listening to your voice...');
      onTranscriptTypeChange('user');
    } else {
      onTranscriptChange('');
      onTranscriptTypeChange(null);
    }
  }, [currentState, onTranscriptChange, onTranscriptTypeChange]);

  // Get audio track for visualizer
  const audioTrack = localParticipant?.audioTrackPublications.values().next().value?.audioTrack;

  return (
    <div className="text-center w-full">
      <div className="mb-4">
        {/* Connection status */}
        {roomState === 'connecting' && (
          <div className="mb-4 text-blue-600 text-sm font-medium">
            🔄 Connecting to voice server...
          </div>
        )}
        {roomState === 'connected' && (
          <div className="mb-4 text-green-600 text-sm font-medium">
            ✅ Connected! Start speaking...
          </div>
        )}

        {/* Animated microphone icon based on state */}
        <div className="flex justify-center mb-4">
          {currentState === 'listening' && (
            <div className="relative">
              <div className="w-20 h-20 bg-purple-600 rounded-full flex items-center justify-center animate-pulse">
                <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path fillRule="evenodd" d="M7 4a3 3 0 016 0v4a3 3 0 11-6 0V4zm4 10.93A7.001 7.001 0 0017 8a1 1 0 10-2 0A5 5 0 015 8a1 1 0 00-2 0 7.001 7.001 0 006 6.93V17H6a1 1 0 100 2h8a1 1 0 100-2h-3v-2.07z" clipRule="evenodd" />
                </svg>
              </div>
              <div className="absolute inset-0 w-20 h-20 bg-purple-400 rounded-full animate-ping opacity-75"></div>
            </div>
          )}
          {currentState === 'speaking' && (
            <div className="relative">
              <div className="w-20 h-20 bg-gradient-to-br from-pink-500 to-purple-600 rounded-full flex items-center justify-center">
                <svg className="w-10 h-10 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M2 5a2 2 0 012-2h7a2 2 0 012 2v4a2 2 0 01-2 2H9l-3 3v-3H4a2 2 0 01-2-2V5z" />
                  <path d="M15 7v2a4 4 0 01-4 4H9.828l-1.766 1.767c.28.149.599.233.938.233h2l3 3v-3h2a2 2 0 002-2V9a2 2 0 00-2-2h-1z" />
                </svg>
              </div>
              <div className="absolute inset-0 w-20 h-20 bg-pink-400 rounded-full animate-ping opacity-50"></div>
            </div>
          )}
          {roomState === 'connecting' && (
            <div className="w-20 h-20 bg-blue-600 rounded-full flex items-center justify-center">
              <div className="flex space-x-1">
                <div className="w-3 h-3 bg-white rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                <div className="w-3 h-3 bg-white rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                <div className="w-3 h-3 bg-white rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
              </div>
            </div>
          )}
          {currentState === 'idle' && roomState === 'connected' && (
            <div className="w-20 h-20 bg-gray-300 rounded-full flex items-center justify-center">
              <svg className="w-10 h-10 text-gray-500" fill="currentColor" viewBox="0 0 20 20">
                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clipRule="evenodd" />
              </svg>
            </div>
          )}
        </div>

        {/* Audio visualizer if available */}
        {audioTrack && currentState === 'listening' && (
          <div className="mb-2">
            <div className="flex justify-center gap-1">
              {[...Array(15)].map((_, i) => (
                <div
                  key={i}
                  className="w-1 bg-purple-600 rounded-full animate-pulse"
                  style={{
                    height: `${20 + Math.random() * 30}px`,
                    animationDelay: `${i * 0.1}s`,
                  }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="space-y-1">
        <p className="text-lg font-semibold text-gray-700">
          {roomState === 'connecting' && '📡 Connecting...'}
          {roomState === 'connected' && currentState === 'listening' && '🎤 Listening...'}
          {roomState === 'connected' && currentState === 'speaking' && '🗣️ AI Speaking...'}
          {roomState === 'connected' && currentState === 'idle' && 'Ready to talk'}
          {roomState === 'disconnected' && 'Disconnected'}
        </p>
        <p className="text-sm text-gray-500">
          {roomState === 'connecting' && 'Setting up voice connection...'}
          {roomState === 'connected' && currentState === 'listening' && 'Your words will appear below'}
          {roomState === 'connected' && currentState === 'speaking' && 'Listen to the AI response'}
          {roomState === 'connected' && currentState === 'idle' && 'Unmute your microphone and start speaking'}
          {roomState === 'disconnected' && 'Connection lost'}
        </p>
      </div>
    </div>
  );
}
