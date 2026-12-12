'use client'
import Link from 'next/link'
import { useRef, useState, useEffect, type PointerEvent } from 'react'
import { LINKS, SOCIALS } from '@/components/site/links'
import './coast.css'

function ocean() {
  const context = new AudioContext()
  const buffer = context.createBuffer(
    1,
    context.sampleRate * 9,
    context.sampleRate,
  )
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  const wind = context.createBufferSource(),
    filter = context.createBiquadFilter(),
    gain = context.createGain(),
    wave = context.createOscillator(),
    depth = context.createGain()
  wind.buffer = buffer
  wind.loop = true
  filter.frequency.value = 750
  gain.gain.value = 0.17
  wave.frequency.value = 0.115
  depth.gain.value = 0.09
  wave.connect(depth).connect(gain.gain)
  wind.connect(filter).connect(gain).connect(context.destination)
  wind.start()
  wave.start()

  return context
}
export default function Home() {
  const sky = useRef<HTMLDivElement>(null)
  const clock = useRef<HTMLSpanElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const audio = useRef<AudioContext | null>(null)
  const timer = useRef<number | undefined>(undefined)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  useEffect(() => {
    const format = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Los_Angeles',
      hour: 'numeric',
      minute: '2-digit',
    })
    function tick() {
      if (clock.current)
        clock.current.textContent =
          'San Francisco Bay Area　·　' + format.format(new Date())
    }
    tick()
    const interval = setInterval(tick, 10000)
    return () => {
      clearInterval(interval)
      clearInterval(timer.current)
      void audio.current?.close()
      audio.current = null
    }
  }, [])
  function moveSky(e: PointerEvent) {
    if (
      sky.current &&
      e.pointerType === 'mouse' &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    )
      sky.current.style.transform =
        'translate(' +
        (0.5 - e.clientX / innerWidth) * 1.2 +
        'vw,' +
        (0.5 - e.clientY / innerHeight) * 1.2 +
        'vh)'
  }
  async function toggleSound() {
    const ctx = (audio.current ??= ocean())
    await (playing ? ctx.suspend() : ctx.resume())
    setPlaying(ctx.state === 'running')
  }
  function start() {
    setElapsed(0)
    dialog.current?.showModal()
    const began = performance.now()
    timer.current = window.setInterval(() => {
      const seconds = Math.floor((performance.now() - began) / 1000)
      if (seconds >= 60) dialog.current?.close()
      else setElapsed(seconds)
    }, 100)
  }
  return (
    <div id="coast" onPointerMove={moveSky}>
      <div id="sky" ref={sky}></div>
      {Array.from({ length: 38 }, (_, i) => (
        <span
          aria-hidden="true"
          className="dust"
          key={i}
          style={{
            left: ((i * 37) % 100) + '%',
            width: 2 + (i % 5),
            height: 2,
            animationDuration: 10 + ((i * 7) % 16) + 's',
            animationDelay: -((i * 13) % 25) + 's',
          }}
        />
      ))}
      <header>
        <a className="brand" href="#coast">
          <svg
            id="sun"
            viewBox="-20 -20 40 40"
            aria-hidden="true"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
          >
            {Array.from({ length: 18 }, (_, i) => (
              <path
                key={i}
                transform={'rotate(' + 20 * i + ')'}
                d="M0 -6V-18"
              />
            ))}
          </svg>
          Joseph Ayinde
        </a>
        <nav>
          <Link href={LINKS.work.href}>Work</Link>
          <Link href={LINKS.about.href}>About</Link>
          <a href={LINKS.lab.href}>Lam Lab ↗</a>
          <button
            id="sound"
            aria-label="Ocean sound"
            aria-pressed={playing}
            onClick={toggleSound}
          >
            <span className="wave">
              <i></i>
              <i></i>
              <i></i>
              <i></i>
              <i></i>
            </span>
            <span>{playing ? 'Sound on' : 'Sound off'}</span>
          </button>
        </nav>
      </header>
      <main>
        <h1>
          Look up from the
          <br />
          screen <em>for a second.</em>
        </h1>
        <p>
          I’m Joseph Ayinde. I run{' '}
          <a href={LINKS.lab.href}>The Learning and Memory Lab</a>, where we’re
          building a world in which humans and machines learn together.
        </p>
        <div className="row">
          <button id="start" onClick={start}>
            <svg
              width="21"
              height="21"
              viewBox="-12 -12 24 24"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <circle cy="-4" r="6" />
              <circle cy="4" r="6" />
              <circle cx="-4" r="6" />
              <circle cx="4" r="6" />
            </svg>
            Breathe with me
          </button>
          <small>One minute. Nothing else.</small>
        </div>
      </main>
      <footer>
        <nav>
          {[LINKS.email, ...SOCIALS].map((link) => (
            <a key={link.href} href={link.href}>
              {link.label} ↗
            </a>
          ))}
        </nav>
        <span id="time" ref={clock}></span>
      </footer>
      <dialog
        ref={dialog}
        onClose={() => clearInterval(timer.current)}
        aria-label="One minute of breathing"
      >
        <span style={{ maxWidth: 260, lineHeight: 1.6 }}>
          There’s no rush here. This page will wait while you do.
        </span>
        <div id="orb">
          <span id="phase" aria-live="polite">
            {elapsed % 10 < 4 ? 'Breathe in' : 'Breathe out'}
          </span>
          <span id="remaining">
            {elapsed === 0
              ? '1:00'
              : '0:' + String(60 - elapsed).padStart(2, '0')}
          </span>
        </div>
        <button id="stop" onClick={() => dialog.current?.close()}>
          End session
        </button>
      </dialog>
    </div>
  )
}
