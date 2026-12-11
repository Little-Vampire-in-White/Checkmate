import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import '@fontsource/anton'
import './App.css'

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

export default function App() {
  const initialSave = useState(readSave)[0]
  const [game, setGame] = useState(() => initialSave?.fen ? new Chess(initialSave.fen) : new Chess())
  const [level, setLevel] = useState(initialSave?.level ?? 0)
  const [lives, setLives] = useState(initialSave?.lives ?? 3)
  const [screen, setScreen] = useState(initialSave?.screen || 'menu')
  const [selected, setSelected] = useState(null)
  const [suggestedMoves, setSuggestedMoves] = useState([])
  const [message, setMessage] = useState(initialSave?.message || 'CHOOSE A NIGHT')
  const [victory, setVictory] = useState(false)
  const [mediumChoice, setMediumChoice] = useState(false)
  const [retryState, setRetryState] = useState(null)
  const [thinking, setThinking] = useState(false)
  const [uninstalling, setUninstalling] = useState(false)
  const [setupStep, setSetupStep] = useState(0)
  const [setupComplete, setSetupComplete] = useState(() => localStorage.getItem('checkmate-setup-complete') === 'true')
  const enemyTimerRef = useRef(null)
  const uninstallTimerRef = useRef(null)
  const audioContextRef = useRef(null)
  const ambientAudioRef = useRef(null)
  const [ambientEnabled, setAmbientEnabled] = useState(false)
  const [fakeReset, setFakeReset] = useState(false)
  const [resetElapsed, setResetElapsed] = useState(0)
  const [fakeOobe, setFakeOobe] = useState(false)
  const [oobeElapsed, setOobeElapsed] = useState(0)
  const [gameOver, setGameOver] = useState(false)
  const resetTimerRef = useRef(null)
  const oobeTimerRef = useRef(null)
  const gameOverTimerRef = useRef(null)

  const board = useMemo(() => game.board(), [game])

  useEffect(() => () => {
    window.clearTimeout(enemyTimerRef.current)
    window.clearTimeout(uninstallTimerRef.current)
    window.clearInterval(resetTimerRef.current)
    window.clearInterval(oobeTimerRef.current)
    window.clearTimeout(gameOverTimerRef.current)
    ambientAudioRef.current?.pause()
  }, [])

  useEffect(() => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ level, lives, screen, fen: game.fen(), message }))
  }, [level, lives, screen, game, message])

  useEffect(() => {
    window.electronAPI?.isHardModeLocked().then((locked) => {
      if (locked) setScreen('game')
    })
  }, [])

  function startNight(index = 0) {
    setLevel(index)
    setLives(3)
    setGame(new Chess())
    setSelected(null)
    setSuggestedMoves([])
    setVictory(false)
    setMediumChoice(false)
    setRetryState(null)
    setThinking(false)
    setUninstalling(false)
    setMessage(`${LEVELS[index].name} // YOUR MOVE`)
    setScreen('game')
    window.electronAPI?.setHardMode(index === 2)
    if (!ambientEnabled) {
      const audio = new Audio('./audio/ambient-drone.wav')
      audio.loop = true
      audio.volume = 1.0
      ambientAudioRef.current = audio
      audio.play().then(() => setAmbientEnabled(true)).catch(() => setAmbientEnabled(false))
    }
  }

  function resetNight() {
    if (lives <= 0) return
    setLives(3)
    setGame(new Chess())
    setSelected(null)
    setSuggestedMoves([])
    setRetryState(null)
    setThinking(false)
    setMessage('NIGHT RESTARTED // YOUR MOVE')
  }

  function chooseFallbackComputerMove(position) {
    const moves = position.moves({ verbose: true })
    if (!moves.length) return null

    if (level === 0) {
      // eslint-disable-next-line react-hooks/purity -- event-driven Easy fallback choice
      return moves[Math.floor(Math.random() * moves.length)]
    }

    const captures = moves.filter((move) => move.captured)
    if (level === 1 && captures.length) {
      // eslint-disable-next-line react-hooks/purity -- event-driven Medium fallback choice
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

  async function chooseComputerMove(position) {
    const moves = position.moves({ verbose: true })
    if (!moves.length) return null

    if (window.electronAPI?.choosePrologMove) {
      const difficulty = LEVELS[level].key
      const moveDescriptions = moves.map((move) =>
        `${move.from}|${move.to}|${move.captured || ''}|${move.san || ''}`
      )

      const reply = await window.electronAPI.choosePrologMove(difficulty, moveDescriptions)
      if (reply) {
        const [from, to] = String(reply).split('-')
        const prologMove = moves.find((move) => move.from === from && move.to === to)
        if (prologMove) return prologMove
      }
    }

    return chooseFallbackComputerMove(position)
  }

  function handleSquare(rowIndex, colIndex) {
    if (lives <= 0) {
      setRetryState('NO LIVES REMAINING')
      return
    }
    if (thinking || screen !== 'game' || game.isGameOver() || game.turn() !== 'w') return

    const square = `${'abcdefgh'[colIndex]}${8 - rowIndex}`
    const piece = game.get(square)

    if (selected) {
      try {
        const playerMove = new Chess(game.fen())
        playerMove.move({ from: selected, to: square, promotion: 'q' })
        setSelected(null)
        setSuggestedMoves([])

        if (playerMove.isCheckmate()) {
          setGame(playerMove)
          setVictory(true)
          setMediumChoice(level === 1)
          setMessage('YOU SURVIVED // NIGHT WON')
          playVictoryChime()
          window.electronAPI?.showWindowsMessage('Shift Complete', 'Congratulations. You survived the night.')
          return
        }
        if (playerMove.isDraw() || playerMove.isStalemate()) {
          const nextLives = Math.max(0, lives - 1)
          setLives(nextLives)
          if (level === 2 && nextLives === 0) triggerFakeReset()
          else setRetryState(playerMove.isStalemate() ? 'STALEMATE' : 'DRAW')
          setGame(playerMove)
          return
        }

        setThinking(true)
        setMessage('OPPONENT THINKING')
        setGame(playerMove)

        enemyTimerRef.current = window.setTimeout(async () => {
          const enemyMove = new Chess(playerMove.fen())
          const move = await chooseComputerMove(enemyMove)
          if (move) enemyMove.move({ from: move.from, to: move.to, promotion: 'q' })
          setGame(enemyMove)
          setThinking(false)

          if (enemyMove.isCheckmate()) {
            const nextLives = Math.max(0, lives - 1)
            setLives(nextLives)
            if (level === 2 && nextLives === 0) triggerFakeReset()
            else setRetryState(enemyMove.turn() === 'w' ? 'YOU WERE FOUND' : 'SHIFT LOST')
          } else if (enemyMove.isDraw() || enemyMove.isStalemate()) {
            const nextLives = Math.max(0, lives - 1)
            setLives(nextLives)
            if (level === 2 && nextLives === 0) triggerFakeReset()
            else setRetryState(enemyMove.isStalemate() ? 'STALEMATE' : 'DRAW')
          } else {
            setMessage(enemyMove.isCheck() ? 'CHECK // WATCH THE CAMERA' : `${LEVELS[level].name} // YOUR MOVE`)
          }
        }, [650, 950, 1250][level])
      } catch {
        if (piece?.color === 'w') {
          setSelected(square)
          setSuggestedMoves(game.moves({ square, verbose: true }).map((move) => move.to))
        } else {
          setSelected(null)
          setSuggestedMoves([])
        }
      }
      return
    }

    if (piece?.color === 'w') {
      setSelected(square)
      setSuggestedMoves(game.moves({ square, verbose: true }).map((move) => move.to))
    }
  }

  function beginHardVictoryRemoval() {
    setUninstalling(true)
    window.electronAPI?.showWindowsMessage(
      'Shift Complete',
      'Congratulations. You survived the final night. The terminal will now be removed.'
    )

    uninstallTimerRef.current = window.setTimeout(async () => {
      localStorage.removeItem(SAVE_KEY)
      localStorage.removeItem('checkmate-setup-complete')
      await window.electronAPI?.completeHardVictory()
    }, 6500)
  }

  function finishCampaign() {
    window.electronAPI?.unlockHardMode()
    setVictory(false)
    setMediumChoice(false)
    setScreen('menu')
    setLevel(0)
    setLives(3)
    setGame(new Chess())
    setMessage('MEDIUM NIGHT SURVIVED // SHIFT ENDED')
  }

  function continueCampaign() {
    if (level < LEVELS.length - 1) startNight(level + 1)
    else beginHardVictoryRemoval()
  }

  useEffect(() => {
    if (!victory || mediumChoice) return undefined
    const timer = window.setTimeout(() => {
      if (level === 0) startNight(1)
      else if (level === 2) beginHardVictoryRemoval()
    }, 5500)
    return () => window.clearTimeout(timer)
  }, [victory, level]) // eslint-disable-line react-hooks/exhaustive-deps

  function continueSetup() {
    if (setupStep < 2) setSetupStep((step) => step + 1)
    else {
      localStorage.setItem('checkmate-setup-complete', 'true')
      setSetupComplete(true)
    }
  }

  function getAudioContext() {
    const AudioContext = window.AudioContext || window.webkitAudioContext
    if (!AudioContext) return null
    const context = audioContextRef.current || new AudioContext()
    audioContextRef.current = context
    if (context.state === 'suspended') context.resume()
    return context
  }

  function toggleAmbient() {
    if (ambientEnabled) {
      ambientAudioRef.current?.pause()
      setAmbientEnabled(false)
      return
    }

    const audio = new Audio('./audio/ambient-drone.wav')
    audio.loop = true
    audio.volume = 1.0
    ambientAudioRef.current = audio
    audio.play().then(() => setAmbientEnabled(true)).catch(() => setAmbientEnabled(false))
  }

  function playVictoryChime() {
    const context = getAudioContext()
    if (!context) return

    ;[220, 277, 330, 440].forEach((frequency, index) => {
      const oscillator = context.createOscillator()
      const gain = context.createGain()
      const start = context.currentTime + index * 0.18
      oscillator.type = 'square'
      oscillator.frequency.value = frequency
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(0.055, start + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.15)
      oscillator.connect(gain)
      gain.connect(context.destination)
      oscillator.start(start)
      oscillator.stop(start + 0.16)
    })
  }

  function triggerFakeReset() {
    if (level !== 2) return
    setRetryState(null)
    setThinking(false)
    setFakeReset(true)
    setResetElapsed(0)
    window.electronAPI?.showWindowsMessage(
      'Windows',
      'Resetting this PC. Preparing your device...'
    )
  }

  useEffect(() => {
    if (!fakeReset) return undefined

    resetTimerRef.current = window.setInterval(() => {
      setResetElapsed((elapsed) => {
        const next = elapsed + 1
        if (next >= 150) {
          window.clearInterval(resetTimerRef.current)
          setFakeReset(false)
          setFakeOobe(true)
          setOobeElapsed(0)
          setLives(3)
          setRetryState(null)
          setThinking(false)
          window.electronAPI?.showWindowsMessage('Windows', 'Setting up your device...')
        }
        return next
      })
    }, 1000)

    return () => window.clearInterval(resetTimerRef.current)
  }, [fakeReset])

  useEffect(() => {
    if (!fakeOobe) return undefined

    oobeTimerRef.current = window.setInterval(() => {
      setOobeElapsed((elapsed) => {
        const next = elapsed + 1
        if (next >= 30) {
          window.clearInterval(oobeTimerRef.current)
          setFakeOobe(false)
          setGameOver(true)
          window.electronAPI?.showWindowsMessage('Checkmate', 'The shift is over. No lives remain.')
        }
        return next
      })
    }, 1000)

    return () => window.clearInterval(oobeTimerRef.current)
  }, [fakeOobe])

  useEffect(() => {
    if (!gameOver) return undefined

    gameOverTimerRef.current = window.setTimeout(() => {
      window.electronAPI?.unlockHardMode()
      setGameOver(false)
      setLives(3)
      setLevel(0)
      setGame(new Chess())
      setSelected(null)
      setSuggestedMoves([])
      setRetryState(null)
      setThinking(false)
      setScreen('menu')
      setMessage('GAME OVER // EASY MODE RESTORED')
    }, 7000)

    return () => window.clearTimeout(gameOverTimerRef.current)
  }, [gameOver])

  const resetProgress = Math.min(100, Math.round((resetElapsed / 150) * 100))
  const resetRemaining = Math.max(0, 150 - resetElapsed)

  return (
    <main className="cabinet">
      <div className="noise" />
      {fakeReset ? (
        <div className="fake-reset-overlay" role="dialog" aria-modal="true">
          <div className="reset-spinner" aria-hidden="true"><i /><i /><i /><i /><i /></div>
          <h1>Resetting this PC</h1>
          <p>{resetProgress}% complete</p>
          <div className="reset-progress-track"><div style={{ width: `${resetProgress}%` }} /></div>
          <small>Keep this PC connected to power. {resetRemaining}s remaining.</small>
          <div className="reset-prank-label">CHECKMATE // PC RESET SIMULATION</div>
        </div>
      ) : null}

      {fakeOobe ? (
        <div className="fake-oobe-overlay" role="dialog" aria-modal="true">
          <div className="oobe-logo">CHECKMATE</div>
          <div className="oobe-spinner"><i /><i /><i /><i /><i /></div>
          <h1>Just a moment...</h1>
          <p>Setting things up for you</p>
          <small>Completing setup {oobeElapsed} / 30</small>
          <div className="oobe-progress"><div style={{ width: `${Math.min(100, oobeElapsed / 30 * 100)}%` }} /></div>
        </div>
      ) : null}

      {gameOver ? (
        <div className="game-over-overlay">
          <p className="game-over-kicker">FINAL NIGHT FAILED</p>
          <h1>YOU LOST</h1>
          <p>The Hard shift is complete. Returning to Easy in 7 seconds.</p>
        </div>
      ) : null}

      <header className="topbar">
        <button className="back-button" onClick={() => { if (level !== 2) setScreen('menu') }}>◀ MENU</button>
        <div className="title"><span>CHECKMATE</span><small>PROLOG NIGHT SHIFT</small></div>
        <div className="lives">{Array.from({ length: 3 }, (_, i) => <b key={i} className={i < lives ? 'lit' : ''}>♥</b>)}</div>
      </header>

      {!setupComplete ? (
        <section className="setup-wizard">
          <div className="setup-static" />
          <div className="setup-panel">
            <p className="setup-code">OPERATOR SETUP // {String(setupStep + 1).padStart(2, '0')} / 03</p>
            <h1>{['CAMERA LOGIN // DEVICE RECOGNIZED', 'PROTOCOL CHECK // SOMETHING IS WATCHING', 'SHIFT ACCEPTANCE // DO NOT LOOK AWAY'][setupStep]}</h1>
            <p className="setup-copy">{[
              'CAM 00 recognizes this device. No operator name is required.',
              'Easy and Medium may close normally. Hard Mode seals the terminal until victory.',
              'Three lives remain. The board remembers every restart.',
            ][setupStep]}</p>
            <button className="setup-button" onClick={continueSetup}>{setupStep < 2 ? 'CONTINUE' : 'ENTER THE NIGHT'}</button>
          </div>
        </section>
      ) : null}

      {screen === 'menu' ? (
        <section className="menu-screen">
          <div className="camera-feed"><div className="static-lines" /><div className="king-shadow">♚</div><div className="camera-label">CAM 06 // OFFICE</div></div>
          <div className="night-select">
            <p className="signal">{message}</p>
            <button className="play-button" onClick={() => startNight(level)}><span>NEW SHIFT</span><strong>PLAY</strong></button>
            <button className="ambience-toggle" onClick={toggleAmbient}>{ambientEnabled ? 'AMBIENCE // ON' : 'AMBIENCE // OFF'}</button>
          </div>
        </section>
      ) : (
        <section className="game-screen">
          <aside className="telemetry">
            <p>NIGHT {level + 1} / 3</p>
            <p>TURN // {game.turn() === 'w' ? 'PLAYER' : 'PROLOG'}</p>
            <p className="status-copy">{message}</p>
          </aside>

          <div className="board-wrap">
            <div className="board">
              {board.map((row, rowIndex) => row.map((piece, colIndex) => {
                const square = `${'abcdefgh'[colIndex]}${8 - rowIndex}`
                const dark = (rowIndex + colIndex) % 2 === 1
                return (
                  <button key={square} className={`square ${dark ? 'dark' : 'light'} ${selected === square ? 'selected' : ''} ${suggestedMoves.includes(square) ? 'suggested' : ''}`} onClick={() => handleSquare(rowIndex, colIndex)} aria-label={square}>
                    {piece ? <span className={`piece ${piece.color === 'w' ? 'white' : 'black'}`}>{PIECES[piece.color + piece.type.toUpperCase()]}</span> : null}
                  </button>
                )
              }))}
            </div>
          </div>

          {victory ? (
            <div className="overlay victory-overlay">
              <div className="fireworks">{Array.from({ length: 18 }, (_, index) => <i key={index} style={{ '--burst': index, left: `${5 + ((index * 29) % 90)}%`, top: `${8 + ((index * 37) % 82)}%` }} />)}</div>
              <div className="victory-message">
                <p className="victory-kicker">{level === 2 ? 'FINAL NIGHT SURVIVED' : `NIGHT ${level + 1} SURVIVED`}</p>
                <h2 style={{ fontFamily: 'Anton, sans-serif' }}>{uninstalling ? 'CONGRATULATIONS' : 'SHIFT COMPLETE'}</h2>
                <div className="victory-stars">{uninstalling ? 'REMOVING THIS TERMINAL...' : '★ ★ ★'}</div>
                {mediumChoice ? (
                  <div className="medium-choice">
                    <p>CONTINUE OR FINISH THE SHIFT?</p>
                    <button className="action-button" onClick={() => startNight(2)}>CONTINUE TO HARD</button>
                    <button className="action-button" onClick={finishCampaign}>FINISH</button>
                  </div>
                ) : (
                  <button className="action-button victory-button" onClick={continueCampaign} disabled={uninstalling}>{uninstalling ? 'PLEASE WAIT' : level === 0 ? 'BEGIN MEDIUM' : 'REMOVE TERMINAL'}</button>
                )}
              </div>
            </div>
          ) : null}

          {retryState ? (
            <div className="overlay retry-overlay">
              <div className="retry-message">
                <p className="retry-kicker">SHIFT INTERRUPTED</p>
                <h2>{retryState}</h2>
                <p>Lives remaining: {lives}</p>
                <button className="action-button retry-button" onClick={resetNight} disabled={lives <= 0}>{lives <= 0 ? 'NO RETRIES LEFT' : 'RETRY NIGHT'}</button>
              </div>
            </div>
          ) : null}
        </section>
      )}

      <footer><span>LOCAL SIGNAL</span><span>POWER 99%</span><time>03:00</time></footer>
    </main>
  )
}
