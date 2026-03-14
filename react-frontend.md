# ClawHive — React frontend patterns

## What this skill covers

React components, hooks, and testing patterns specific to this project. Always TypeScript, always tested.

## Key patterns

### Tauri IPC hook

```typescript
// src/hooks/useTauriCommand.ts
import { invoke } from '@tauri-apps/api/core'  // Tauri v2 (NOT @tauri-apps/api/tauri)
import { useState, useEffect, useCallback, useRef } from 'react'

export function useTauriCommand<T>(
  command: string,
  args?: Record<string, unknown>,
  pollIntervalMs?: number
) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const argsRef = useRef(args)
  argsRef.current = args

  const fetchData = useCallback(async () => {
    try {
      const result = await invoke<T>(command, argsRef.current)
      setData(result)
      setError(null)
    } catch (e) {
      setError(String(e))
    } finally {
      setLoading(false)
    }
  }, [command])

  useEffect(() => {
    fetchData()
    if (!pollIntervalMs) return
    const id = setInterval(fetchData, pollIntervalMs)
    return () => clearInterval(id)
  }, [fetchData, pollIntervalMs])

  return { data, error, loading, refetch: fetchData }
}
```

### Device list hook

```typescript
// src/features/fleet/useDevices.ts
import { useTauriCommand } from '../../hooks/useTauriCommand'

export type DeviceState = 'Connected' | 'AdbEnabled' | 'Unauthorized' | 'Installing' | 'Ready' | 'Error' | 'Offline'

export interface Device {
  serial: string
  model: string
  androidVersion: number
  state: DeviceState
  cpuPercent?: number
  ramUsedMb?: number
  ramTotalMb?: number
  batteryPercent?: number
  isCharging?: boolean
  temperatureC?: number
  openclawVersion?: string
  errorMessage?: string
}

export function useDevices() {
  return useTauriCommand<Device[]>('list_devices', {}, 3000)
}
```

### DeviceCard component

```typescript
// src/features/fleet/DeviceCard.tsx
import { Device } from './useDevices'

const STATE_COLORS: Record<DeviceState, string> = {
  Connected: 'bg-gray-100 text-gray-700',
  AdbEnabled: 'bg-blue-100 text-blue-700',
  Unauthorized: 'bg-orange-100 text-orange-700',
  Installing: 'bg-yellow-100 text-yellow-700',
  Ready: 'bg-green-100 text-green-700',
  Error: 'bg-red-100 text-red-700',
  Offline: 'bg-gray-200 text-gray-500',
}

interface Props {
  device: Device
  onRestart: (serial: string) => void
  onViewLogs: (serial: string) => void
}

export function DeviceCard({ device, onRestart, onViewLogs }: Props) {
  return (
    <div
      data-testid={`device-card-${device.serial}`}
      className="rounded-xl border border-gray-200 p-4 flex flex-col gap-3"
    >
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm">{device.model}</span>
        <span
          data-testid="device-state-badge"
          className={`text-xs px-2 py-0.5 rounded-full ${STATE_COLORS[device.state]}`}
        >
          {device.state}
        </span>
      </div>

      {device.state === 'Ready' && (
        <div className="text-xs text-gray-500 flex gap-4">
          {device.cpuPercent !== undefined && (
            <span data-testid="cpu-usage">CPU {device.cpuPercent.toFixed(1)}%</span>
          )}
          {device.ramUsedMb !== undefined && device.ramTotalMb !== undefined && (
            <span data-testid="ram-usage">
              RAM {device.ramUsedMb}/{device.ramTotalMb} MB
            </span>
          )}
        </div>
      )}

      {device.state === 'Error' && (
        <p data-testid="error-message" className="text-xs text-red-600">
          {device.errorMessage}
        </p>
      )}

      <div className="flex gap-2">
        <button
          data-testid="btn-restart"
          onClick={() => onRestart(device.serial)}
          disabled={device.state === 'Offline' || device.state === 'Installing'}
          className="text-xs px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 disabled:opacity-40"
        >
          Restart
        </button>
        <button
          data-testid="btn-logs"
          onClick={() => onViewLogs(device.serial)}
          className="text-xs px-3 py-1 rounded-lg bg-gray-100 hover:bg-gray-200"
        >
          Logs
        </button>
      </div>
    </div>
  )
}
```

### Testing DeviceCard

```typescript
// src/features/fleet/DeviceCard.test.tsx
import { render, screen, fireEvent } from '@testing-library/react'
import { DeviceCard } from './DeviceCard'

const baseDevice = {
  serial: 'emulator-5554',
  model: 'Pixel 4',
  androidVersion: 11,
}

it('shows Ready badge when state is Ready', () => {
  render(
    <DeviceCard
      device={{ ...baseDevice, state: 'Ready', cpuPercent: 12.5, ramUsedMb: 800, ramTotalMb: 2048 }}
      onRestart={vi.fn()}
      onViewLogs={vi.fn()}
    />
  )
  expect(screen.getByTestId('device-state-badge')).toHaveTextContent('Ready')
  expect(screen.getByTestId('cpu-usage')).toHaveTextContent('12.5%')
})

it('shows error message when state is Error', () => {
  render(
    <DeviceCard
      device={{ ...baseDevice, state: 'Error', errorMessage: 'OpenClaw crashed' }}
      onRestart={vi.fn()}
      onViewLogs={vi.fn()}
    />
  )
  expect(screen.getByTestId('error-message')).toHaveTextContent('OpenClaw crashed')
})

it('calls onRestart with serial when button clicked', () => {
  const onRestart = vi.fn()
  render(
    <DeviceCard
      device={{ ...baseDevice, state: 'Ready' }}
      onRestart={onRestart}
      onViewLogs={vi.fn()}
    />
  )
  fireEvent.click(screen.getByTestId('btn-restart'))
  expect(onRestart).toHaveBeenCalledWith('emulator-5554')
})

it('disables restart button when Offline', () => {
  render(
    <DeviceCard
      device={{ ...baseDevice, state: 'Offline' }}
      onRestart={vi.fn()}
      onViewLogs={vi.fn()}
    />
  )
  expect(screen.getByTestId('btn-restart')).toBeDisabled()
})
```

### Tauri event listener hook

```typescript
// src/hooks/useTauriEvent.ts — for real-time log streaming
import { useEffect, useState } from 'react'
import { listen } from '@tauri-apps/api/event'  // same path in Tauri v2

export function useDeviceLogs(serial: string) {
  const [lines, setLines] = useState<string[]>([])

  useEffect(() => {
    const unlisten = listen<{ serial: string; line: string }>('device-log', (event) => {
      if (event.payload.serial === serial) {
        setLines(prev => [...prev.slice(-500), event.payload.line]) // keep last 500 lines
      }
    })

    return () => { unlisten.then(fn => fn()) }
  }, [serial])

  return lines
}
```

## Rules

- Every component file must have a matching `.test.tsx` file
- All interactive elements must have `data-testid` attributes
- No hardcoded colors — use Tailwind utility classes
- No `any` types — if you don't know the type, define it
- Keep components under 150 lines — split into smaller pieces if larger
