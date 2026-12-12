'use client'

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { PenaltyGame, type Phase, type PhaseInfo } from './game'
import { soundPreferred } from './sfx'
import { computeLayout, zoneRects, type Layout, type Zone } from './scene'
import { GATE_ATTEMPTS_KEY, GATE_OPEN_EVENT, GATE_STORAGE_KEY } from './constants'
import { useVisitor } from '@/components/site/visitor'
import './gate.css'

const ZONES: { zone: Zone; label: string; key: string; aria: string }[] = [
  { zone: -1, label: 'Left', key: '←', aria: 'Dive left' },
  { zone: 0, label: 'Center', key: '↑', aria: 'Stay in the middle' },
  { zone: 1, label: 'Right', key: '→', aria: 'Dive right' },
]

const AGAIN_LINES = ['Watch where he stands.', 'He’s watching you too.', 'Trust the first read.', 'One more. Breathe.']

function copyFor(phase: Phase, info: PhaseInfo, name?: string) {
  const { attempt, choice, ballZone, note } = info
  const to = name ? `, ${name}` : ''
  if (phase === 'saved') {
    const lead = note ? `${note} ` : attempt === 1 ? 'First time. ' : ''
    return { title: 'Saved.', sub: `${lead}Come on in${to}.` }
  }
  if (phase === 'scored') {
    if (note) return { title: 'Goal.', sub: note }
    if (ballZone === 0 && choice !== 0) return { title: 'Goal.', sub: 'Chipped down the middle. Cheeky.' }
    if (choice === 0) return { title: 'Goal.', sub: 'He picked a corner.' }
    return { title: 'Goal.', sub: 'He went the other way.' }
  }
  if (attempt === 1) return { title: 'Pick a side.', sub: 'Read the striker. Choose where to dive.' }
  return { title: 'Again.', sub: AGAIN_LINES[(attempt - 2) % AGAIN_LINES.length] }
}

const useIsoLayoutEffect = typeof window === 'undefined' ? useEffect : useLayoutEffect

const isOpen = () => document.documentElement.getAttribute('data-gate') === 'open'

export function PenaltyGate() {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const gameRef = useRef<PenaltyGame | null>(null)
  const [active, setActive] = useState(true)
  const [leaving, setLeaving] = useState(false)
  const [layout, setLayout] = useState<Layout | null>(null)
  const [phase, setPhase] = useState<Phase>('aim')
  const [info, setInfo] = useState<PhaseInfo>({ attempt: 1 })
  const [sound, setSound] = useState(soundPreferred)
  const [hover, setHover] = useState<Zone | null>(null)
  const firstName = useVisitor()?.guest?.name.split(' ')[0]

  useIsoLayoutEffect(() => {
    if (isOpen()) setActive(false)
  }, [])

  const finish = useCallback(() => {
    try {
      sessionStorage.setItem(GATE_STORAGE_KEY, 'open')
    } catch {}
    document.documentElement.setAttribute('data-gate', 'open')
    window.scrollTo(0, 0)
    window.dispatchEvent(new Event(GATE_OPEN_EVENT))
    setActive(false)
  }, [])

  useEffect(() => {
    if (!active || isOpen()) return
    const canvas = canvasRef.current
    const root = rootRef.current
    if (!canvas || !root) return

    const game = new PenaltyGame(canvas, {
      onPhase: (p, i) => {
        if (p === 'saved') {
          try {
            sessionStorage.setItem(GATE_ATTEMPTS_KEY, String(i.attempt))
          } catch {}
        }
        setPhase(p)
        setInfo(i)
      },
      onExit: () => {
        setLeaving(true)
        window.setTimeout(finish, 580)
      },
    })
    gameRef.current = game

    const measure = () => {
      const W = root.clientWidth
      const H = root.clientHeight
      if (!W || !H) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(2_250_000 / (W * H)), 8192 / (1.5 * W))
      game.resize(W, H, dpr)
      setLayout(computeLayout(W, H))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(root)
    const mq = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    mq.addEventListener('change', measure)

    const swallow = (e: Event) => {
      e.stopPropagation()
      if (e.cancelable) e.preventDefault()
    }
    root.addEventListener('wheel', swallow, { passive: false })
    root.addEventListener('touchmove', swallow, { passive: false })

    return () => {
      ro.disconnect()
      mq.removeEventListener('change', measure)
      root.removeEventListener('wheel', swallow)
      root.removeEventListener('touchmove', swallow)
      game.destroy()
      gameRef.current = null
    }
  }, [active, finish])

  const choose = useCallback((zone: Zone) => {
    gameRef.current?.choose(zone)
  }, [])

  useEffect(() => {
    if (!active || isOpen()) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const onButton = (e.target as HTMLElement | null)?.closest?.('button')
      const map: Record<string, Zone> = {
        ArrowLeft: -1,
        a: -1,
        ArrowUp: 0,
        ArrowDown: 0,
        w: 0,
        s: 0,
        ArrowRight: 1,
        d: 1,
      }
      if (e.key === ' ' && !onButton) {
        e.preventDefault()
        choose(0)
        return
      }
      const z = map[e.key] ?? map[e.key.toLowerCase()]
      if (z !== undefined) {
        e.preventDefault()
        choose(z)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, choose])

  const toggleSound = () => {
    const next = !sound
    setSound(next)
    const s = gameRef.current?.sound
    s?.setEnabled(next)
    if (next) s?.wake()
  }

  const setHoverZone = (z: Zone | null) => {
    setHover(z)
    gameRef.current?.setHover(z)
  }

  if (!active) return null

  const rects = layout ? zoneRects(layout) : null
  const copy = copyFor(phase, info, firstName)
  const showCopy = phase !== 'play'
  const canChoose = phase === 'aim'
  const columns =
    layout && rects
      ? [
          { left: 0, right: rects.splits[0] },
          { left: rects.splits[0], right: rects.splits[1] },
          { left: rects.splits[1], right: layout.W },
        ]
      : null
  const labelX = rects
    ? [
        (rects.goal.left + rects.splits[0]) / 2,
        (rects.splits[0] + rects.splits[1]) / 2,
        (rects.splits[1] + rects.goal.right) / 2,
      ]
    : null

  return (
    <div
      ref={rootRef}
      className="penalty-gate fixed inset-0 z-[10000] overflow-hidden bg-[#03050a] text-white select-none"
      style={{
        opacity: leaving ? 0 : 1,

        transition: 'opacity 550ms ease',
        touchAction: 'none',
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="gate-title"
      aria-describedby="gate-sub"
    >
      <canvas ref={canvasRef} className="absolute inset-0 block h-full w-full" aria-hidden />

      {layout && (
        <>
          <div className="match-hud">
            <span className="match-brand">
              <svg
                viewBox="-20 -20 40 40"
                width="30"
                height="30"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                aria-hidden
              >
                {Array.from({ length: 18 }, (_, i) => (
                  <path key={i} transform={'rotate(' + 20 * i + ')'} d="M0 -6V-18" />
                ))}
              </svg>
              Joseph Ayinde
            </span>
            <button type="button" onClick={toggleSound} aria-pressed={sound} aria-label="Match sound">
              <svg
                width="18"
                height="18"
                viewBox="0 0 18 18"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="1.7"
                aria-hidden
              >
                <path d="M1 7v4M5 4v10M9 1v16M13 4v10M17 7v4" />
              </svg>
              Sound {sound ? 'on' : 'off'}
            </button>
          </div>
          <div className="match-title" style={{ top: layout.headY }}>
            <span>One save to enter{firstName ? ', ' + firstName : ''}</span>
            <div aria-live="polite">
              <AnimatePresence mode="wait">
                {showCopy && (
                  <motion.div
                    key={phase + info.attempt}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -3 }}
                    transition={{ duration: 0.22 }}
                  >
                    <h1 id="gate-title">
                      {copy.title === 'Pick a side.' ? (
                        <>
                          Pick a <em>side.</em>
                        </>
                      ) : (
                        <em>{copy.title}</em>
                      )}
                    </h1>
                    <p id="gate-sub">{copy.sub}</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
          <div className="match-count">Attempt {String(info.attempt).padStart(2, '0')}</div>
          {columns &&
            ZONES.map(({ zone, aria }, i) => (
              <button
                key={zone}
                type="button"
                aria-label={aria}
                disabled={!canChoose}
                onClick={() => choose(zone)}
                onPointerEnter={(e) => e.pointerType === 'mouse' && setHoverZone(zone)}
                onPointerLeave={() => setHoverZone(null)}
                onFocus={() => setHoverZone(zone)}
                onBlur={() => setHoverZone(null)}
                className="absolute outline-none disabled:cursor-default enabled:cursor-pointer"
                style={{
                  left: columns[i].left,
                  width: columns[i].right - columns[i].left,
                  top: layout.topBand,
                  bottom: 0,
                  WebkitTapHighlightColor: 'transparent',
                }}
              />
            ))}

          {labelX && (
            <div aria-hidden className="match-options" style={{ top: layout.labelY, opacity: canChoose ? 1 : 0 }}>
              {ZONES.map(({ zone, label, key }, i) => (
                <span key={zone} style={{ left: labelX[i] }} data-lit={hover === zone}>
                  <b>{key}</b>
                  {label}
                </span>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
