import { useState } from 'react';
import { GameView } from './components/game/GameView';
import { createRandomAvatar } from './components/lobby/AvatarBuilder';
import { HomeScreen } from './components/lobby/HomeScreen';
import { LobbyView } from './components/lobby/LobbyView';
import { useSocket } from './hooks/useSocket';
import { useTheme } from './hooks/useTheme';
import type { AvatarConfig } from './types/game';

function getInitialRoomCode(): string {
  const params = new URLSearchParams(window.location.search);
  const code = params.get('room') || '';
  return code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

export function App() {
  const { dark, toggleDark } = useTheme();
  const [nickname, setNickname] = useState(
    () => localStorage.getItem('drauess_nickname') || '',
  );
  const [avatar, setAvatar] = useState<AvatarConfig>(() => createRandomAvatar());
  const [initialRoomCode] = useState<string>(() => getInitialRoomCode());

  const {
    connected,
    room,
    turnState,
    initialCanvasSync,
    feed,
    playerId,
    isSpectator,
    error,
    notice,
    clearError,
    clearNotice,
    createRoom,
    joinRoom,
    updateSettings,
    kickPlayer,
    voteKickPlayer,
    startGame,
    selectWord,
    submitGuess,
    playAgain,
    leaveRoom,
    registerCanvasHandlers,
    emitStrokeStart,
    emitStrokePoints,
    emitStrokeEnd,
    emitFill,
    emitUndo,
    emitClear,
    emitSnapshot,
  } = useSocket();

  const handleNicknameChange = (next: string) => {
    setNickname(next);
    localStorage.setItem('drauess_nickname', next);
  };

  if (room && playerId) {
    if (room.phase === 'lobby') {
      return (
        <LobbyView
          room={room}
          playerId={playerId}
          isSpectator={isSpectator}
          error={error}
          notice={notice}
          onClearError={clearError}
          onClearNotice={clearNotice}
          dark={dark}
          onToggleDark={toggleDark}
          onUpdateSettings={updateSettings}
          onKickPlayer={kickPlayer}
          onVoteKickPlayer={voteKickPlayer}
          onStartGame={startGame}
          onLeaveRoom={leaveRoom}
        />
      );
    }

    return (
      <GameView
        room={room}
        turnState={turnState}
        initialCanvasSync={initialCanvasSync}
        feed={feed}
        playerId={playerId}
        isSpectator={isSpectator}
        dark={dark}
        onToggleDark={toggleDark}
        onSelectWord={selectWord}
        onSubmitGuess={submitGuess}
        onPlayAgain={playAgain}
        onLeaveRoom={leaveRoom}
        registerCanvasHandlers={registerCanvasHandlers}
        onStrokeStart={emitStrokeStart}
        onStrokePoints={emitStrokePoints}
        onStrokeEnd={emitStrokeEnd}
        onFill={emitFill}
        onUndo={emitUndo}
        onClear={emitClear}
        onSnapshot={emitSnapshot}
      />
    );
  }

  return (
    <HomeScreen
      connected={connected}
      initialRoomCode={initialRoomCode}
      nickname={nickname}
      onNicknameChange={handleNicknameChange}
      avatar={avatar}
      onAvatarChange={setAvatar}
      error={error}
      onClearError={clearError}
      dark={dark}
      onToggleDark={toggleDark}
      onCreateRoom={createRoom}
      onJoinRoom={joinRoom}
    />
  );
}

export default App;
