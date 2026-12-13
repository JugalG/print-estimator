// Spreadsheet-style editable table used by every rate-book tab.

import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  FileButton,
  Group,
  NumberInput,
  Select,
  Table,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import { modals } from '@mantine/modals'
import { notifications } from '@mantine/notifications'
import { IconDownload, IconPlus, IconTrash, IconUpload } from '@tabler/icons-react'
import { useEffect, useMemo, useState } from 'react'
import type { BaseRecord } from '../data/types'
import { download, parseCsv, toCsv } from '../lib/csv'
import { newId } from '../lib/store'

export interface Column<T> {
  key: keyof T & string
  label: string
  type: 'text' | 'number' | 'select'
  options?: { value: string; label: string }[]
  width?: number
  placeholder?: string
  /** Returns an error message for the value, or null. */
  validate?: (value: string, row: T) => string | null
}

interface Props<T extends BaseRecord> {
  name: string
  rows: T[]
  columns: Column<T>[]
  makeNew: () => T
  onSave: (rows: T[]) => void
  onDelete: (id: string) => void
  isStale: (r: T) => boolean
  /** Numeric fields changed by the bulk % tool. */
  bulkFields?: (keyof T & string)[]
}

function CellEditor<T extends BaseRecord>({ row, col, onCommit }: { row: T; col: Column<T>; onCommit: (v: unknown) => void }) {
  const value = row[col.key] as unknown
  const [draft, setDraft] = useState<string>(value === undefined || value === null ? '' : String(value))
  useEffect(() => {
    setDraft(value === undefined || value === null ? '' : String(value))
  }, [value])
  const error = col.validate ? col.validate(draft, row) : null

  if (col.type === 'select')
    return (
      <Select
        size="xs"
        className="cell-input"
        data={col.options ?? []}
        value={String(value ?? '')}
        onChange={(v) => v !== null && onCommit(v)}
        allowDeselect={false}
        comboboxProps={{ withinPortal: true }}
        w={col.width}
      />
    )
  if (col.type === 'number')
    return (
      <NumberInput
        size="xs"
        className="cell-input num"
        hideControls
        thousandSeparator=","
        thousandsGroupStyle="lakh"
        decimalScale={4}
        value={draft === '' ? '' : Number(draft)}
        onChange={(v) => setDraft(v === '' ? '' : String(v))}
        onBlur={() => {
          const nv = draft === '' ? 0 : Number(draft)
          if (nv !== Number(value ?? 0)) onCommit(nv)
        }}
        w={col.width ?? 100}
      />
    )
  return (
    <TextInput
      size="xs"
      className="cell-input"
      value={draft}
      placeholder={col.placeholder}
      error={error ?? undefined}
      onChange={(e) => setDraft(e.currentTarget.value)}
      onBlur={() => {
        if (draft !== String(value ?? '')) onCommit(draft)
      }}
      w={col.width ?? 160}
    />
  )
}

export function RecordTable<T extends BaseRecord>({
  name,
  rows,
  columns,
  makeNew,
  onSave,
  onDelete,
  isStale,
  bulkFields,
}: Props<T>) {
  const [selected, setSelected] = useState<string[]>([])
  const [bulkPct, setBulkPct] = useState<number | ''>('')
  const [filter, setFilter] = useState('')

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => columns.some((c) => String(r[c.key] ?? '').toLowerCase().includes(q)))
  }, [rows, columns, filter])

  const allSelected = shown.length > 0 && shown.every((r) => selected.includes(r.id))

  const applyBulk = () => {
    if (bulkPct === '' || !bulkFields?.length) return
    const f = 1 + Number(bulkPct) / 100
    const changed = rows
      .filter((r) => selected.includes(r.id))
      .map((r) => {
        const out = { ...r } as Record<string, unknown>
        for (const k of bulkFields) out[k] = Math.round(Number(r[k] ?? 0) * f * 100) / 100
        return out as unknown as T
      })
    onSave(changed)
    notifications.show({ message: `${changed.length} row(s) changed by ${bulkPct}%` })
    setBulkPct('')
  }

  const exportCsv = () => {
    const headers = ['id', ...columns.map((c) => c.label)]
    const data = rows.map((r) => [r.id, ...columns.map((c) => r[c.key] as string | number)])
    download(`${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, toCsv(headers, data))
  }

  const importCsv = async (file: File | null) => {
    if (!file) return
    const table = parseCsv(await file.text())
    const [head, ...body] = table
    if (!head) return
    const idx = (label: string) => head.findIndex((h) => h.trim().toLowerCase() === label.toLowerCase())
    const idCol = idx('id')
    const out: T[] = []
    for (const line of body) {
      const id = idCol >= 0 ? line[idCol]?.trim() : ''
      const base = (id && rows.find((r) => r.id === id)) || { ...makeNew(), id: id || newId() }
      const rec = { ...base } as Record<string, unknown>
      for (const c of columns) {
        const i = idx(c.label) >= 0 ? idx(c.label) : idx(c.key)
        if (i < 0) continue
        const raw = (line[i] ?? '').trim()
        rec[c.key] = c.type === 'number' ? Number(raw.replace(/,/g, '')) || 0 : raw
      }
      out.push(rec as unknown as T)
    }
    onSave(out)
    notifications.show({ message: `Imported ${out.length} row(s)` })
  }

  const confirmDelete = (r: T) =>
    modals.openConfirmModal({
      title: 'Delete this row?',
      children: <Text size="sm">Saved estimates keep their own copy of the rate, so they will not change.</Text>,
      labels: { confirm: 'Delete', cancel: 'Cancel' },
      confirmProps: { color: 'red' },
      onConfirm: () => onDelete(r.id),
    })

  return (
    <div>
      <Group justify="space-between" mb="xs" gap="xs">
        <Group gap="xs">
          <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => onSave([makeNew()])}>
            Add row
          </Button>
          <TextInput size="xs" placeholder="Search" value={filter} onChange={(e) => setFilter(e.currentTarget.value)} w={160} />
        </Group>
        <Group gap="xs">
          {bulkFields && selected.length > 0 && (
            <Group gap={4}>
              <NumberInput
                size="xs"
                w={90}
                placeholder="± %"
                suffix="%"
                value={bulkPct}
                onChange={(v) => setBulkPct(v === '' ? '' : Number(v))}
              />
              <Button size="xs" variant="light" onClick={applyBulk} disabled={bulkPct === ''}>
                Change {selected.length} selected
              </Button>
            </Group>
          )}
          <Tooltip label="Download as CSV (opens in Excel)">
            <ActionIcon variant="default" onClick={exportCsv} aria-label="Export CSV">
              <IconDownload size={16} />
            </ActionIcon>
          </Tooltip>
          <FileButton onChange={importCsv} accept=".csv,text/csv">
            {(props) => (
              <Tooltip label="Import CSV: rows with a known id are updated, others are added">
                <ActionIcon variant="default" {...props} aria-label="Import CSV">
                  <IconUpload size={16} />
                </ActionIcon>
              </Tooltip>
            )}
          </FileButton>
        </Group>
      </Group>

      <Table.ScrollContainer minWidth={600}>
        <Table striped highlightOnHover verticalSpacing={4} horizontalSpacing={6}>
          <Table.Thead>
            <Table.Tr>
              {bulkFields && (
                <Table.Th w={30}>
                  <Checkbox
                    size="xs"
                    checked={allSelected}
                    onChange={() => setSelected(allSelected ? [] : shown.map((r) => r.id))}
                    aria-label="Select all"
                  />
                </Table.Th>
              )}
              {columns.map((c) => (
                <Table.Th key={c.key}>
                  <Text size="xs" fw={600}>
                    {c.label}
                  </Text>
                </Table.Th>
              ))}
              <Table.Th>
                <Text size="xs" fw={600}>
                  Updated
                </Text>
              </Table.Th>
              <Table.Th />
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {shown.map((r) => (
              <Table.Tr key={r.id}>
                {bulkFields && (
                  <Table.Td>
                    <Checkbox
                      size="xs"
                      checked={selected.includes(r.id)}
                      onChange={() =>
                        setSelected((s) => (s.includes(r.id) ? s.filter((x) => x !== r.id) : [...s, r.id]))
                      }
                      aria-label="Select row"
                    />
                  </Table.Td>
                )}
                {columns.map((c) => (
                  <Table.Td key={c.key}>
                    <CellEditor row={r} col={c} onCommit={(v) => onSave([{ ...r, [c.key]: v }])} />
                  </Table.Td>
                ))}
                <Table.Td>
                  <Group gap={4} wrap="nowrap">
                    <Text size="xs" c="dimmed" className="num">
                      {r.updatedAt ? new Date(r.updatedAt).toLocaleDateString('en-IN') : ''}
                    </Text>
                    {r.sample && (
                      <Badge size="xs" color="orange" variant="light">
                        Sample
                      </Badge>
                    )}
                    {!r.sample && isStale(r) && (
                      <Badge size="xs" color="yellow" variant="light">
                        Check rate
                      </Badge>
                    )}
                  </Group>
                </Table.Td>
                <Table.Td>
                  <ActionIcon variant="subtle" color="red" onClick={() => confirmDelete(r)} aria-label="Delete row">
                    <IconTrash size={16} />
                  </ActionIcon>
                </Table.Td>
              </Table.Tr>
            ))}
            {shown.length === 0 && (
              <Table.Tr>
                <Table.Td colSpan={columns.length + 3}>
                  <Text size="sm" c="dimmed" ta="center" py="md">
                    No rows yet
                  </Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </div>
  )
}
