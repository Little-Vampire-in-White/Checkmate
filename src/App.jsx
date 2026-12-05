import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import './App.css'
import '@fontsource/anton'

const PIECES = {
  wK: '♔', wQ: '♕', wR: '♖', wB: '♗', wN: '♘', wP: '♙',
  bK: '♚', bQ: '♛', bR: '♜', bB: '♝', bN: '♞', bP: '♟',
}

const LEVELS = [
  { name: 'EASY', key: 'easy' },
  { name: 'MEDIUM', key: 'medium' },
  { name: 'HARD', key: 'hard' },
]

const SAVE_KEY = 'checkmate-night-shift-save'

function readSave() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null') } catch { return null }
}

function App() {
  const [initialSave] = useState(readSave)
  const [game, setGame] = useState(() => initialSave?.fen ? new Chess(initialSave.fen) : new Chess())
  const [selected, setSelected] = useState(null)
  const [lives, setLives] = useState(initialSave?.lives ?? 3)
  const [screen, setScreen] = useState(initialSave?.screen || 'menu')
  const [message, setMessage] = useState(initialSave?.message || 'CHOOSE A NIGHT')
  const [musicEnabled, setMusicEnabled] = useState(false)
  const [level, setLevel] = useState(initialSave?.level ?? 0)
  const [suggestionsEnabled, setSuggestionsEnabled] = useState(true)
  const [suggestedMoves, setSuggestedMoves] = useState([])
  const [thinking, setThinking] = useState(false)
  const [retryState, setRetryState] = useState(null)
  const [victory, setVictory] = useState(initialSave?.victory ?? false)
  const [setupStep, setSetupStep] = useState(0)
  const [setupComplete, setSetupComplete] = useState(() => localStorage.getItem('checkmate-setup-complete') === 'true')
  const [glitch, setGlitch] = useState(false)
  const [scare, setScare] = useState(false)
  const [glitchSquare, setGlitchSquare] = useState(null)
  const [moveCount, setMoveCount] = useState(initialSave?.moveCount ?? 0)
  const audioContextRef = useRef(null)
  const ambientRef = useRef(null)
  const enemyTimerRef = useRef(null)
  const notificationTimerRef = useRef(null)
  const uninstallTimerRef = useRef(null)
  const [hardLocked, setHardLocked] = useState(false)
  const lowPowerVoiceRef = useRef(false)
  const [uninstalling, setUninstalling] = useState(false)

  const board = useMemo(() => game.board(), [game])

  useEffect(() => () => {
    window.clearTimeout(enemyTimerRef.current)
    window.clearTimeout(notificationTimerRef.current)
    window.clearTimeout(uninstallTimerRef.current)
    ambientRef.current?.forEach((node) => node.stop?.())
    audioContextRef.current?.close()
  }, [])

  useEffect(() => {
    window.electronAPI?.isHardModeLocked().then((locked) => {
      setHardLocked(locked)
      if (locked) setScreen('game')
    })
  }, [])

  function toggleAmbientMusic() {
    if (musicEnabled) {
      ambientRef.current?.forEach((node) => node.stop?.())
      ambientRef.current = null
      setMusicEnabled(false)
      return
    }

    const AudioContext = window.AudioContext || window.webkit.AudioContext
    if (!AudioContext) return

    const context = audioContextRef.current || new AudioContext()
    audioContextRef.current = context

    const drone = context.createOscillator()
    const buzz = context.createOscillator()
    const gain = context.createGain()
    drone.type = 'sawtooth'
    buzz.type = 'triangle'
    drone.frequency.value = 43
    buzz.frequency.value = 86
    gain.gain.value = 0.018

    drone.connect(gain)
    buzz.connect(gain)
    gain.connect(context.destination)
    drone.start()
    buzz.start()
    ambientRef.current = [drone, buzz]
    setMusicEnabled(true)
  }

  function startNight(index = 0) {
    setLevel(index)
    setHardLocked(index === 2)
    window.electronAPI?.setHardMode(index === 2)
    setLives(3)
    setMoveCount(0)
    setGame(new Chess())
    setSelected(null)
    setSuggestedMoves([])
    setVictory(false)
    setRetryState(null)
    setThinking(false)
    setMessage(`${LEVELS[index].name} // YOUR MOVE`)
    setScreen('game')
    if (window.electronAPI) {
      window.electronAPI.askProlog(LEVELS[index].key, 'startpos').then((reply) => {
        setMessage(reply)
      })
    }
  }

  function resetLevel() {
    if (lives <= 0) return
    setLives(3)
    setMoveCount(0)
    setGame(new Chess())
    setSelected(null)
    setSuggestedMoves([])
    setRetryState(null)
    setThinking(false)
    setMessage('NIGHT RESTARTED // YOUR MOVE')
  }

  function playVictorySound() {
    const AudioContext = window.AudioContext || window.webkit.AudioContext
    if (!AudioContext) return
    const context = audioContextRef.current || new AudioContext()
    audioContextRef.current = context

    ;[220, 277, 330, 440].forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime + index * 0.18
      oscillator.type = 'square'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.045, start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.14)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.15)
    })
  }

  function playFootstepSound() {
    const AudioContext = window.AudioContext || window.webkit.AudioContext
    if (!AudioContext) return
    const context = audioContextRef.current || new AudioContext()
    audioContextRef.current = context

    ;[0, 0.22, 0.48].forEach((delay) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime + delay
      oscillator.type = 'triangle'
      oscillator.frequency.setValueAtTime(58, start)
      oscillator.frequency.exponentialRampToValueAtTime(34, start + 0.12)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.09, start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.17)
    })
  }

  function playScareSound() {
    const AudioContext = window.AudioContext || window.webkit.AudioContext
    if (!AudioContext) return
    const context = audioContextRef.current || new AudioContext()
    const oscillator = context.createOscillator()
    const gain = context.createGain()
    oscillator.type = 'sawtooth'
    oscillator.frequency.setValueAtTime(110, context.currentTime)
    oscillator.frequency.exponentialRampToValueAtTime(38, context.currentTime + 0.42)
    gain.gain.setValueAtTime(0.08, context.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.45)
    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start()
    oscillator.stop(context.currentTime + 0.46)
  }

  function chooseComputerMove(position) {
    const moves = position.moves({ verbose: true })
    if (!moves.length) return null

    if (level === 0) {
      // eslint-disable-next-line react-hooks/purity -- event-driven Easy AI choice
      return moves[Math.floor(Math.random() * moves.length)]
    }

    const captures = moves.filter((move) => move.captured)
    if (level === 1 && captures.length) {
      // eslint-disable-next-line react-hooks/purity -- event-driven Medium AI choice
      return captures[Math.floor(Math.random() * captures.length)]
    }

    const scored = moves.map((move) => {
      let score = Math.random()
      if (move.captured) score += { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }[move.captured]
      if (move.san.includes('+')) score += 2
      if (move.san.includes('#')) score += 100
      return { move, score }
    })
    scored.sort((a, b) => b.score - a.score)
    return scored[0].move
  }

  function makeComputerMove(copy) {
    const move = chooseComputerMove(copy)
    if (move) copy.move({ from: move.from, to: move.to, promotion: 'q' })
  }

  function handleSquare(rowIndex, colIndex) {
    if (lives <= 0) {
      setRetryState('NO LIVES REMAINING')
      setThinking(false)
      return
    }
    if (thinking || screen !== 'game' || game.isGameOver() || game.turn() !== 'w') return

    const square = `${'abcdefgh'[colIndex]}${8 - rowIndex}`
    const piece = game.get(square)

    if (selected) {
      try {
        const copy = new Chess(game.fen())
        copy.move({ from: selected, to: square, promotion: 'q' })
        setSelected(null)
        setSuggestedMoves([])

        if (copy.isCheckmate()) {
          setGame(copy)
          setLives(3)
          setVictory(true)
          playVictorySound()
          return
        }

        setThinking(true)
        setMoveCount((count) => count + 1)
        setMessage('OPPONENT THINKING')
        setGame(copy)

        enemyTimerRef.current = window.setTimeout(() => {
          const enemyCopy = new Chess(copy.fen())
          makeComputerMove(enemyCopy)
          setGame(enemyCopy)
          setThinking(false)
          triggerHorrorEffect(enemyCopy)
        }, [650, 950, 1250][level])
      } catch {
        if (piece?.color === 'w') {
          setSelected(square)
          setSuggestedMoves(suggestionsEnabled ? game.moves({ square, verbose: true }).map((move) => move.to) : [])
        } else {
          setSelected(null)
          setSuggestedMoves([])
        }
      }
      return
    }

    if (piece?.color === 'w') {
      setSelected(square)
      setSuggestedMoves(suggestionsEnabled ? game.moves({ square, verbose: true }).map((move) => move.to) : [])
    }
  }

  function continueCampaign() {
    if (level < LEVELS.length - 1) {
      startNight(level + 1)
    } else {
      setUninstalling(true)
      setVictory(true)
      window.electronAPI?.showWindowsMessage('Shift Complete', 'Congratulations. You survived the final night. The terminal will now be removed.')
      uninstallTimerRef.current = window.setTimeout(async () => {
        localStorage.removeItem(SAVE_KEY)
        localStorage.removeItem('checkmate-setup-complete')
        await window.electronAPI?.completeHardVictory()
      }, 6500)
    }
  }

  function continueSetup() {
    if (setupStep < 2) {
      setSetupStep((step) => step + 1)
    } else {
      localStorage.setItem('checkmate-setup-complete', 'true')
      setSetupComplete(true)
      setMessage('SYSTEM READY // CHOOSE PLAY')
    }
  }

  function triggerHorrorEffect(position) {
    const chance = [0.02, 0.06, 0.14][level]
    // eslint-disable-next-line react-hooks/purity -- randomness is intentionally triggered after an enemy move
    if (Math.random() < chance) {
      const moves = position.moves({ verbose: true })
      if (!moves.length) return
      // eslint-disable-next-line react-hooks/purity
      const move = moves[Math.floor(Math.random() * moves.length)]
      if (move?.to) {
        setGlitchSquare(move.to)
        window.setTimeout(() => setGlitchSquare(null), 900)
      }
      setScare(true)
      playScareSound()
      window.setTimeout(() => setScare(false), 520)
    } else {
      setGlitch(true)
      playFootstepSound()
      window.setTimeout(() => setGlitch(false), 420)
    }
  }

  const showCreepyWindowsMessage = useCallback(() => {
    if (screen !== 'game' || victory || retryState) return

    const messages = level === 2
      ? [
          ['Local System', 'No operator movement detected. The board recorded your hesitation.'],
          ['Security Alert', 'A background process was found watching CAM 00.'],
          ['Night Protocol', 'Hard Mode is still active. Do not close this terminal.'],
          ['Connection Lost', 'The opponent has stopped responding. It is not safe to move.'],
        ]
      : [
          ['Local System', 'Unexpected camera activity detected in your area.'],
          ['Night Protocol', 'The board is ready. Your opponent has not moved.'],
          ['Device Status', 'CAM 00 is receiving more movement than expected.'],
        ]

    const selectedMessage = messages[Math.floor(Math.random() * messages.length)]
    window.electronAPI?.showWindowsMessage(selectedMessage[0], selectedMessage[1])
  }, [screen, victory, retryState, level])

  const powerPercent = Math.max(7, 99 - moveCount * 4 - (3 - lives) * 12)
  const remainingSeconds = Math.max(0, 360 - moveCount * 18)
  const countdownMinutes = String(Math.floor(remainingSeconds / 60)).padStart(2, '0')
  const countdownSeconds = String(remainingSeconds % 60).padStart(2, '0')

  useEffect(() => {
    if (powerPercent <= 25 && !lowPowerVoiceRef.current) {
      lowPowerVoiceRef.current = true
      if ('speechSynthesis' in window) {
        const warning = new SpeechSynthesisUtterance('Power failure detected. Continue the protocol.')
        warning.rate = 0.72
        warning.pitch = 0.45
        warning.volume = 0.75
        window.speechSynthesis.cancel()
        window.speechSynthesis.speak(warning)
      }
    }
  }, [powerPercent])

  useEffect(() => {
    if (!victory) return undefined
    const timer = window.setTimeout(() => {
      if (level < LEVELS.length - 1) startNight(level + 1)
      else {
        setUninstalling(true)
        setVictory(true)
        window.electronAPI?.showWindowsMessage('Shift Complete', 'Congratulations. You survived the final night. The terminal will now be removed.')
        uninstallTimerRef.current = window.setTimeout(async () => {
          localStorage.removeItem(SAVE_KEY)
          localStorage.removeItem('checkmate-setup-complete')
          await window.electronAPI?.completeHardVictory()
        }, 6500)
      }
    }, 5500)
    return () => window.clearTimeout(timer)
  }, [victory, level])

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      level,
      lives,
      screen,
      fen: game.fen(),
      message,
      victory,
      thinking,
      moveCount,
    }))
  }, [level, lives, screen, game, message, victory, thinking, moveCount])

  useEffect(() => {
    if (screen !== 'game' || !setupComplete || victory || retryState) return undefined

    const delay = 30000 + Math.floor(Math.random() * 30000)
    notificationTimerRef.current = window.setTimeout(() => {
      showCreepyWindowsMessage()
    }, delay)

    return () => window.clearTimeout(notificationTimerRef.current)
  }, [screen, level, victory, retryState, moveCount, setupComplete, showCreepyWindowsMessage])

  return (
    <main className={`cabinet ${glitch ? 'glitching' : ''} ${level === 2 ? 'hard-atmosphere' : ''}`}>
      <div className="noise" />
      {scare ? (
        <div className="scare-overlay" aria-hidden="true">
          <div className="scare-face">♚</div>
        </div>
      ) : null}
      <header className="topbar">
        <button className="back-button" onClick={() => { if (!hardLocked) setScreen('menu') }} aria-label="Main menu" disabled={hardLocked}>◀ MENU</button>
        <div className="title"><span>CHECKMATE</span><small>PROLOG NIGHT SHIFT</small></div>
        <div className="lives" aria-label={`${lives} lives`}>{Array.from({ length: 3 }, (_, i) => <b key={i} className={i < lives ? 'lit' : ''}>♥</b>)}</div>
      </header>

      {!setupComplete ? (
        <section className="setup-wizard" role="dialog" aria-modal="true">
          <div className="setup-static" />
          <div className="setup-panel">
            <p className="setup-code">OPERATOR SETUP // {String(setupStep + 1).padStart(2, '0')} / 03</p>
            <h1>{[
              'CAMERA LOGIN // DEVICE RECOGNIZED',
              'PROTOCOL CHECK // SOMETHING IS WATCHING',
              'SHIFT ACCEPTANCE // DO NOT LOOK AWAY',
            ][setupStep]}</h1>
            <p className="setup-copy">{[
              'CAM 00 recognizes this device. No operator name is required. The board has already logged the attempt.',
              'Pulse check complete. Easy and Medium may close normally. Hard Mode seals the terminal until the final night is survived.',
              'Three lives remain. The countdown has begun. Do not minimize the camera feed. It remembers every restart.',
            ][setupStep]}</p>
            <div className="setup-progress" aria-label={`Setup step ${setupStep + 1} of 3`}>
              {[0, 1, 2].map((step) => <i key={step} className={step <= setupStep ? 'active' : ''} />)}
            </div>
            <button className="setup-button" onClick={continueSetup}>{setupStep < 2 ? 'CONTINUE' : 'ENTER THE NIGHT'}</button>
          </div>
        </section>
      ) : null}

      {screen === 'menu' ? (
        <section className="menu-screen">
          <div className="camera-feed">
            <div className="static-lines" />
            <div className="king-shadow">♚</div>
            <div className="camera-label">CAM 06 // OFFICE</div>
          </div>
          <div className="night-select">
            <p className="signal">{message}</p>
            <button className="play-button" onClick={() => startNight(level)}>
              <span>NEW SHIFT</span><strong>PLAY</strong>
            </button>
            <label className="ambience-toggle">
              <input type="checkbox" checked={musicEnabled} onChange={() => toggleAmbientMusic()} /> AMBIENCE
            </label>
            <label className="suggestion-toggle">
              <input type="checkbox" checked={suggestionsEnabled} onChange={(event) => setSuggestionsEnabled(event.target.checked)} /> MOVE SUGGESTIONS
            </label>
          </div>
        </section>
      ) : (
        <section className="game-screen">
          <aside className="telemetry">
            <p>NIGHT {level + 1} / {LEVELS.length}</p>
            <p>SHIFT // {countdownMinutes}:{countdownSeconds}</p>
            <p>POWER // {powerPercent}%</p>
            <p>TURN // {game.turn() === 'w' ? 'PLAYER' : 'PROLOG'}</p>
            <p className="status-copy">{message}</p>
          </aside>

          <div className="board-wrap">
            <div className="board" role="grid" aria-label="Chess board">
              {board.map((row, rowIndex) => row.map((piece, colIndex) => {
                const square = `${'abcdefgh'[colIndex]}${8 - rowIndex}`
                const dark = (rowIndex + colIndex) % 2 === 1
                return (
                  <button
                    key={square}
                    className={`square ${dark ? 'dark' : 'light'} ${selected === square ? 'selected' : ''} ${suggestedMoves.includes(square) ? 'suggested' : ''} ${glitchSquare === square ? 'glitch-square' : ''}`}
                    onClick={() => handleSquare(rowIndex, colIndex)}
                    aria-label={square}
                  >
                    {piece ? <span className={`piece ${piece.color === 'w' ? 'white' : 'black'}`}>{PIECES[piece.color + piece.type.toUpperCase()]}</span> : null}
                  </button>
                )
              }))}
            </div>
          </div>

          {victory ? (
            <div className="overlay victory-overlay">
              <div className="fireworks" aria-hidden="true">
                {Array.from({ length: 18 }, (_, index) => (
                  <i key={index} style={{ '--burst': index, left: `${5 + ((index * 29) % 90)}%`, top: `${8 + ((index * 37) % 82)}%` }} />
                ))}
              </div>
              <div className="victory-message">
                <p className="victory-kicker">{level === 2 ? 'FINAL NIGHT SURVIVED' : `NIGHT ${level + 1} SURVIVED`}</p>
                <h2 style={{ fontFamily: 'Anton, sans-serif' }}>{uninstalling ? 'CONGRATULATIONS' : 'SHIFT COMPLETE'}</h2>
                <div className="victory-stars">{uninstalling ? 'REMOVING THIS TERMINAL...' : '★ ★ ★'}</div>
                <button className="action-button victory-button" onClick={continueCampaign} disabled={uninstalling}>
                  {uninstalling ? 'PLEASE WAIT' : level < LEVELS.length - 1 ? `BEGIN ${LEVELS[level + 1].name}` : 'REMOVE TERMINAL'}
                </button>
              </div>
            </div>
          ) : null}

          {retryState ? (
            <div className="overlay retry-overlay">
              <div className="retry-message">
                <p className="retry-kicker">SHIFT INTERRUPTED</p>
                <h2>{retryState}</h2>
                <p>Lives remaining: {lives}</p>
                <button className="action-button retry-button" onClick={resetLevel} disabled={lives <= 0}>{lives <= 0 ? 'NO RETRIES LEFT' : 'RETRY NIGHT'}</button>
              </div>
            </div>
          ) : null}

          <aside className="controls">
            <p>LAST MOVE</p>
            <strong>{game.history().at(-1)?.toUpperCase() || '---'}</strong>
          </aside>
        </section>
      )}

      <footer><span>POWER {powerPercent}%</span><span>{powerPercent <= 25 ? 'POWER CRITICAL' : 'LOCAL SIGNAL'}</span><time>{countdownMinutes}:{countdownSeconds}</time></footer>
    </main>
  )
}

export default App
