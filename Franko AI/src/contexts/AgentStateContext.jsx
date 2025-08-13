
import React, { createContext, useState, useContext, useCallback } from 'react';

const AgentStateContext = createContext();

export const useAgentState = () => useContext(AgentStateContext);

export const AgentStateProvider = ({ children }) => {
  const [mode, setMode] = useState('voice'); // 'voice' | 'web_search' | 'computer_use'
  const [task, setTask] = useState(null);
  const [searchResults, setSearchResults] = useState(null);
  const [runId, setRunId] = useState(null);
  const [streamUrl, setStreamUrl] = useState(null);

  const clearAgentState = useCallback(() => {
    setMode('voice');
    setTask(null);
    setSearchResults(null);
    setRunId(null);
    setStreamUrl(null);
  }, []);

  const value = {
    mode,
    setMode,
    task,
    setTask,
    searchResults,
    setSearchResults,
    runId,
    setRunId,
    streamUrl,
    setStreamUrl,
    clearAgentState,
  };

  return (
    <AgentStateContext.Provider value={value}>
      {children}
    </AgentStateContext.Provider>
  );
};
