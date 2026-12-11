import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Annotation,
  EntryInfo,
  PairDetail,
  PairRods,
  Stage,
  StructureView,
} from './types'
import { MOORHEN_ASSETS } from './assets'

type Status =
  | { kind: 'idle' }
  | { kind: 'running'; stage: Stage; filename: string; startedAt: number }
  // The File is kept so the viewer can read the structure again. Only the
  // ArrayBuffer copy is transferred to the worker; the File itself stays
  // readable, which avoids holding a second copy of a to-be-80 MB structure.
  | {
      kind: 'done'
      annotation: Annotation
      filename: string
      file: File
      elapsedMs: number
    }
  | { kind: 'error'; message: string; filename: string }

/** A question asked of the worker after a run, awaiting its reply. */
interface Request {
  type: 'mmcif' | 'detail' | 'view' | 'info' | 'rods'
  resolve: (value: never) => void
  reject: (error: Error) => void
}

/**
 * Runs the NAPAIR WebAssembly module in a worker.
 *
 * The file never leaves the browser: it is read into an ArrayBuffer, handed to
 * the worker, and annotated in WebAssembly. There is no upload and no server.
 */
export function useNapair() {
  const workerRef = useRef<Worker | null>(null)
  const [status, setStatus] = useState<Status>({ kind: 'idle' })
  const pending = useRef<{ filename: string; file: File; startedAt: number } | null>(null)
  // Post-run questions, in flight. Kept apart from `pending` so one that fails
  // reports itself without discarding the results already on screen.
  const requests = useRef<Request[]>([])

  useEffect(() => {
    const worker = new Worker(`${MOORHEN_ASSETS}/napair-worker.js`)
    workerRef.current = worker

    worker.onmessage = (event: MessageEvent) => {
      const data = event.data ?? {}
      const job = pending.current

      if (data.type === 'stage') {
        // 'ready' is the preload finishing, which must not look like a run.
        if (job === null) return
        setStatus({ kind: 'running', stage: data.stage, ...job })
        return
      }
      if (data.type === 'result') {
        pending.current = null
        setStatus({
          kind: 'done',
          annotation: JSON.parse(data.json) as Annotation,
          filename: job?.filename ?? '',
          file: job!.file,
          elapsedMs: job ? performance.now() - job.startedAt : 0,
        })
        return
      }
      if (
        data.type === 'mmcif' ||
        data.type === 'detail' ||
        data.type === 'view' ||
        data.type === 'info' ||
        data.type === 'rods'
      ) {
        const index = requests.current.findIndex((r) => r.type === data.type)
        if (index === -1) return
        const [request] = requests.current.splice(index, 1)
        request.resolve((data.type === 'mmcif' ? data.text : JSON.parse(data.json)) as never)
        return
      }
      if (data.type === 'error') {
        const request = requests.current.shift()
        if (request !== undefined) {
          request.reject(new Error(data.message))
          return
        }
        pending.current = null
        setStatus({ kind: 'error', message: data.message, filename: job?.filename ?? '' })
      }
    }

    worker.onerror = (event) => {
      pending.current = null
      requests.current.splice(0).forEach((r) => r.reject(new Error('the analysis worker failed')))
      setStatus({
        kind: 'error',
        message: event.message || 'the analysis worker failed to start',
        filename: '',
      })
    }

    // Fetching and instantiating ~3.4 MB takes a moment and needs no input, so
    // it starts now rather than when a file is chosen.
    worker.postMessage({ type: 'preload' })

    return () => {
      worker.terminate()
      workerRef.current = null
    }
  }, [])

  const ask = useCallback(<T,>(type: Request['type'], message: object) => {
    const worker = workerRef.current
    if (worker === null) return Promise.reject(new Error('the analysis worker is not running'))
    return new Promise<T>((resolve, reject) => {
      requests.current.push({ type, resolve: resolve as Request['resolve'], reject })
      worker.postMessage({ type, ...message })
    })
  }, [])

  const analyze = useCallback(async (file: File) => {
    const worker = workerRef.current
    if (worker === null) return

    const job = { filename: file.name, file, startedAt: performance.now() }
    pending.current = job
    setStatus({ kind: 'running', stage: 'reading', ...job })

    const buffer = await file.arrayBuffer()
    // Transferred, not copied: a ribosomal mmCIF runs to tens of megabytes.
    worker.postMessage({ type: 'analyze', buffer, filename: file.name, validation: true }, [buffer])
  }, [])

  /** The annotated mmCIF for the run currently on screen. */
  const exportMmcif = useCallback(() => ask<string>('mmcif', {}), [ask])

  /**
   * What the file says about the entry: title, method, resolution.
   *
   * Asked for separately rather than returned with the analysis, because it
   * comes from the CIF document's header categories rather than from
   * napair::to_json — whose output is held byte-identical to the native tool's
   * (wasm/verify.mjs) and so cannot carry extra fields.
   */
  const entryInfo = useCallback(() => ask<EntryInfo>('info', {}), [ask])

  /**
   * One annotation examined up close, for the viewer.
   *
   * `refComps` and `bodyComps` are the two residue names of each definition's
   * nearest curated reference, read from its own file. They decide which way
   * round that reference is laid down, which the geometry cannot do for a
   * class whose two bases share a purine/pyrimidine kind. Each definition has
   * its own nearest reference, so each needs its own pair of names.
   */
  const pairDetail = useCallback(
    (
      annotationId: number,
      radius: number,
      refComps?: [string, string],
      bodyComps?: [string, string]
    ) =>
      ask<PairDetail>('detail', {
        annotationId,
        radius,
        refComp1: refComps?.[0] ?? '',
        refComp2: refComps?.[1] ?? '',
        bodyComp1: bodyComps?.[0] ?? '',
        bodyComp2: bodyComps?.[1] ?? '',
      }),
    [ask]
  )

  /**
   * A rod per base pair of the model -- what the viewer draws in place of the
   * base ladder. Asked for separately from `structureView` because the two
   * change for different reasons: the rods depend only on the annotations and
   * the colour mode, while the document has to be written out atom by atom.
   */
  const pairVectors = useCallback(
    (mode: string, model: number, canonical: string) =>
      ask<PairRods>('rods', { mode, model, canonical }),
    [ask]
  )

  /** The model's nucleotides, with the ranges that take each colour. */
  const structureView = useCallback(
    (mode: string, model: number, canonical: string) =>
      ask<StructureView>('view', { mode, model, canonical }),
    [ask]
  )

  const reset = useCallback(() => {
    pending.current = null
    setStatus({ kind: 'idle' })
  }, [])

  return {
    status,
    analyze,
    exportMmcif,
    entryInfo,
    pairDetail,
    pairVectors,
    structureView,
    reset,
  }
}
