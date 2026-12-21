import { useEffect, useRef } from 'react'
import type { LimitParams, ReadoutDefinition } from '../data/types'
import { toDisplay } from '../data/units'
import { formatDuration, formatNumber } from './format'
import { READOUTS } from './text'
import { useTicker } from './ticker'
import {
  TREND_WINDOW_S,
  type TrendBuffer,
  type TrendScale,
  addSample,
  createTrendBuffer,
  trendCoversS,
  trendIndex,
  trendScale,
} from './trend'
import styles from './TrendChart.module.css'

const DRAW_MS = 66
/** With reduced motion the line moves in one step each second. */
const DRAW_REDUCED_MS = 1000

export interface TrendChartProps {
  readonly definition: ReadoutDefinition
  /** In engine units. Called on every frame. */
  readonly getValue: () => number | undefined
  /** Simulated time, s. The chart stops when it stops. */
  readonly getTimeS: () => number
  /** A number that changes each time the simulation starts again. The chart then clears. */
  readonly getRun: () => number
  readonly limits?: readonly LimitParams[]
}

/**
 * One value over the last 60 seconds that the user watched, on a canvas. At a higher speed it covers more
 * simulated time, and the label below says how much. It takes samples and draws from the shared loop, and
 * never renders React. It draws only when there is a new sample.
 */
export function TrendChart({ definition, getValue, getTimeS, getRun, limits }: TrendChartProps) {
  const { label, unit, decimals } = definition
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const highRef = useRef<HTMLSpanElement>(null)
  const lowRef = useRef<HTMLSpanElement>(null)
  const coversRef = useRef<HTMLSpanElement>(null)
  const coversSpokenRef = useRef<HTMLSpanElement>(null)
  const chartRef = useRef<Chart>(null)
  chartRef.current ??= createChart()

  useTicker(() => {
    const chart = chartRef.current!
    const value = getValue()
    const shown = value === undefined ? undefined : toDisplay(value, unit)
    if (addSample(chart.buffer, getRun(), getTimeS(), performance.now(), shown)) chart.stale = true
  })

  useTicker(
    () => {
      const canvas = canvasRef.current
      const chart = chartRef.current!
      if (!canvas || !chart.stale || !highRef.current || !lowRef.current || !coversRef.current)
        return
      chart.stale = false
      const hasData = trendScale(chart.buffer, decimals, chart.scale)
      draw(canvas, chart, hasData)
      for (const limit of hasData ? (limits ?? []) : []) {
        drawLimit(canvas, chart, toDisplay(limit.amber, unit), 'amber')
        drawLimit(canvas, chart, toDisplay(limit.red, unit), 'red')
      }
      highRef.current.textContent = hasData ? formatNumber(chart.scale.high, decimals) : ''
      lowRef.current.textContent = hasData ? formatNumber(chart.scale.low, decimals) : ''
      const coversS = trendCoversS(chart.buffer)
      const covers = READOUTS.trendCovers(formatDuration(coversS))
      if (coversRef.current.textContent !== covers) coversRef.current.textContent = covers
      const spoken = READOUTS.trendCoversSpoken(formatDuration(coversS, 'spoken'))
      const spokenNode = coversSpokenRef.current
      if (spokenNode && spokenNode.textContent !== spoken) spokenNode.textContent = spoken
    },
    prefersReducedMotion() ? DRAW_REDUCED_MS : DRAW_MS,
  )

  // Runs after each render, because a render can change the accent colour.
  useEffect(() => {
    if (canvasRef.current) readColours(canvasRef.current, chartRef.current!)
  })

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const observer = new ResizeObserver(() => {
      canvas.width = Math.round(canvas.clientWidth * devicePixelRatio)
      canvas.height = Math.round(canvas.clientHeight * devicePixelRatio)
      chartRef.current!.stale = true
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  return (
    <div className={styles.chart}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={READOUTS.trend(label)}
        className={styles.canvas}
      />
      <span aria-hidden="true" className={styles.scale}>
        <span ref={highRef} />
        <span ref={lowRef} />
      </span>
      <span className={styles.times}>
        <span ref={coversRef} aria-hidden="true" />
        <span ref={coversSpokenRef} className="visually-hidden" />
        <span aria-hidden="true">{READOUTS.trendEnd}</span>
      </span>
    </div>
  )
}

interface Chart {
  readonly buffer: TrendBuffer
  readonly scale: TrendScale
  readonly colours: { line: string; grid: string; amber: string; red: string }
  stale: boolean
}

function createChart(): Chart {
  return {
    buffer: createTrendBuffer(),
    scale: { low: 0, high: 1 },
    colours: { line: '', grid: '', amber: '', red: '' },
    stale: true,
  }
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function readColours(canvas: HTMLCanvasElement, chart: Chart) {
  const style = getComputedStyle(canvas)
  chart.colours.line = style.getPropertyValue('--accent')
  chart.colours.grid = style.getPropertyValue('--line')
  chart.colours.amber = style.getPropertyValue('--amber')
  chart.colours.red = style.getPropertyValue('--red')
  chart.stale = true
}

/** Space above and below the plot, so a line at the very top is not cut in half. */
const EDGE = 2

function yOf(value: number, { low, high }: TrendScale, height: number): number {
  return height - EDGE - ((value - low) / (high - low)) * (height - 2 * EDGE)
}

function draw(canvas: HTMLCanvasElement, { buffer, scale, colours }: Chart, hasData: boolean) {
  const context = canvas.getContext('2d')
  if (!context) return
  const width = canvas.width / devicePixelRatio
  const height = canvas.height / devicePixelRatio
  context.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0)
  context.clearRect(0, 0, width, height)

  // One line for every 15 s that the user watched
  context.strokeStyle = colours.grid
  context.lineWidth = 1
  context.beginPath()
  for (let i = 0; i <= 4; i++) {
    const x = Math.min(width - 0.5, Math.round((width * i) / 4) + 0.5)
    context.moveTo(x, 0)
    context.lineTo(x, height)
  }
  context.stroke()
  if (!hasData) return

  const now = buffer.shownS[trendIndex(buffer, buffer.length - 1)]!
  context.strokeStyle = colours.line
  context.lineWidth = 1.5
  context.lineJoin = 'round'
  context.beginPath()
  let penDown = false
  for (let i = 0; i < buffer.length; i++) {
    const index = trendIndex(buffer, i)
    const value = buffer.values[index]!
    if (Number.isNaN(value)) {
      penDown = false
      continue
    }
    const x = width * (1 - (now - buffer.shownS[index]!) / TREND_WINDOW_S)
    const y = yOf(value, scale, height)
    if (penDown) context.lineTo(x, y)
    else context.moveTo(x, y)
    penDown = true
  }
  context.stroke()
}

/** Amber has long dashes and red has short ones. Lines outside the scale are left out. */
function drawLimit(
  canvas: HTMLCanvasElement,
  { scale, colours }: Chart,
  value: number,
  level: 'amber' | 'red',
) {
  const context = canvas.getContext('2d')
  if (!context || value < scale.low || value > scale.high) return
  const y = yOf(value, scale, canvas.height / devicePixelRatio)
  context.strokeStyle = colours[level]
  context.lineWidth = 1
  context.setLineDash(level === 'amber' ? [8, 4] : [2, 3])
  context.beginPath()
  context.moveTo(0, y)
  context.lineTo(canvas.width / devicePixelRatio, y)
  context.stroke()
  context.setLineDash([])
}
