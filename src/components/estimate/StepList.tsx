import {
  ActionIcon,
  Badge,
  Button,
  Collapse,
  Group,
  Menu,
  NumberInput,
  Paper,
  Select,
  SimpleGrid,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core'
import {
  IconArrowDown,
  IconArrowUp,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconDots,
  IconPlus,
  IconRefresh,
  IconTrash,
} from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useAppData } from '../../data/AppData'
import { isOverridden } from '../../data/steps'
import type { Material } from '../../data/types'
import { JOB_VARIABLES } from '../../engine/calc'
import { checkExpr } from '../../engine/expr'
import { money, units } from '../../engine/format'
import type { Basis, Step, StepKind, StepResult } from '../../engine/types'
import { newId } from '../../lib/store'
import { AddStepModal } from './AddStepModal'

const KIND_COLOR: Record<StepKind, string> = {
  material: 'grape',
  process: 'indigo',
  labour: 'cyan',
  hamali: 'teal',
  transport: 'orange',
  other: 'gray',
}

function NumField({
  label,
  value,
  onChange,
  allowEmpty,
  suffix,
  description,
}: {
  label: string
  value: number | null
  onChange: (v: number | null) => void
  allowEmpty?: boolean
  suffix?: string
  description?: string
}) {
  return (
    <NumberInput
      size="xs"
      label={label}
      description={description}
      value={value === null ? '' : value}
      hideControls
      decimalScale={4}
      thousandSeparator=","
      thousandsGroupStyle="lakh"
      suffix={suffix}
      placeholder={allowEmpty ? 'job %' : undefined}
      onChange={(v) => onChange(v === '' ? (allowEmpty ? null : 0) : Number(v))}
    />
  )
}

function summary(s: Step, r?: StepResult): string {
  if (!r) return 'Switched off'
  if (s.basis === 'lump') return `Lump sum ${money(s.fixed)}`
  const per = s.basis === 'thousand' ? '/1,000' : ''
  const fixed = s.fixed ? ` + ${money(s.fixed)} fixed` : ''
  return `${units(r.units, s.unitLabel)} × ${money(s.rate)}${per}${fixed}`
}

function StepCard({
  step,
  result,
  index,
  count,
  onChange,
  onMove,
  onDuplicate,
  onDelete,
}: {
  step: Step
  result?: StepResult
  index: number
  count: number
  onChange: (patch: Partial<Step>) => void
  onMove: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const { data, factors } = useAppData()
  const known = useMemo(() => [...JOB_VARIABLES.map((v) => v.name), ...Object.keys(factors)], [factors])
  const driverError = step.basis !== 'lump' && step.driver.trim() ? checkExpr(step.driver, known) : null

  // Has the rate book changed since this step copied its values?
  const src = step.source
  const live = useMemo(() => {
    if (!src) return null
    if (src.collection === 'rates') {
      const r = data.rates.find((x) => x.id === src.id)
      return r ? { rate: r.rate, fixed: r.fixed, minimum: r.minimum } : null
    }
    if (src.collection === 'materials') {
      const m = data.materials.find((x) => x.id === src.id)
      return m ? { rate: m.rate, fixed: 0, minimum: 0 } : null
    }
    if (src.collection === 'labour') {
      const l = data.labour.find((x) => x.id === src.id)
      return l ? { rate: l.rate, fixed: 0, minimum: l.minimum } : null
    }
    const t = data.transport_presets.find((x) => x.id === src.id)
    return t ? { rate: 0, fixed: t.amount, minimum: 0 } : null
  }, [src, data])
  const bookChanged = !!(live && src && (live.rate !== src.rate || live.fixed !== src.fixed || live.minimum !== src.minimum))

  return (
    <Paper withBorder p="xs" style={{ opacity: step.enabled ? 1 : 0.55 }}>
      <Group justify="space-between" wrap="nowrap" gap="xs" align="flex-start">
        <Group gap="xs" wrap="nowrap" style={{ minWidth: 0, flex: 1 }} align="flex-start">
          <Switch
            mt={4}
            size="xs"
            checked={step.enabled}
            onChange={(e) => onChange({ enabled: e.currentTarget.checked })}
            aria-label="Include this step"
          />
          <div style={{ minWidth: 0, flex: 1 }}>
            <Group gap={6} wrap="nowrap">
              <Text fw={600} size="sm" truncate>
                {step.name}
              </Text>
              <Badge size="xs" variant="light" color={KIND_COLOR[step.kind]}>
                {step.kind}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" truncate>
              {step.vendorName ? `${step.vendorName} · ` : ''}
              {summary(step, result)}
            </Text>
            <Group gap={4} mt={2}>
              {result?.minimumApplied && (
                <Badge size="xs" color="yellow" variant="light">
                  Minimum {money(step.minimum)} applied
                </Badge>
              )}
              {isOverridden(step) && (
                <Badge size="xs" color="blue" variant="light">
                  Edited for this quote
                </Badge>
              )}
              {step.pctOverride !== null && (
                <Badge size="xs" color="violet" variant="light">
                  Own % {step.pctOverride}
                </Badge>
              )}
              {(driverError || result?.error) && (
                <Badge size="xs" color="red" variant="light">
                  {driverError || result?.error}
                </Badge>
              )}
            </Group>
          </div>
        </Group>
        <Group gap={2} wrap="nowrap">
          <Text fw={700} size="sm" className="num" mr={4}>
            {result ? money(result.cost) : '—'}
          </Text>
          <ActionIcon variant="subtle" color="gray" onClick={() => setOpen((o) => !o)} aria-label="Edit step">
            {open ? <IconChevronUp size={18} /> : <IconChevronDown size={18} />}
          </ActionIcon>
          <Menu position="bottom-end" withinPortal>
            <Menu.Target>
              <ActionIcon variant="subtle" color="gray" aria-label="Step actions">
                <IconDots size={18} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item leftSection={<IconArrowUp size={14} />} disabled={index === 0} onClick={() => onMove(-1)}>
                Move up
              </Menu.Item>
              <Menu.Item leftSection={<IconArrowDown size={14} />} disabled={index === count - 1} onClick={() => onMove(1)}>
                Move down
              </Menu.Item>
              <Menu.Item leftSection={<IconCopy size={14} />} onClick={onDuplicate}>
                Duplicate
              </Menu.Item>
              <Menu.Item leftSection={<IconTrash size={14} />} color="red" onClick={onDelete}>
                Remove
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        </Group>
      </Group>

      {bookChanged && live && (
        <Group gap="xs" mt={6}>
          <Text size="xs" c="orange.8">
            Rate book now says {money(live.rate || live.fixed)}
            {live.minimum ? `, minimum ${money(live.minimum)}` : ''}.
          </Text>
          <Button
            size="compact-xs"
            variant="light"
            color="orange"
            leftSection={<IconRefresh size={12} />}
            onClick={() =>
              onChange({ rate: live.rate, fixed: live.fixed, minimum: live.minimum, source: { ...src!, ...live } })
            }
          >
            Use new rate
          </Button>
        </Group>
      )}

      <Collapse in={open}>
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs" verticalSpacing={6} mt="xs">
          <TextInput size="xs" label="Step name" value={step.name} onChange={(e) => onChange({ name: e.currentTarget.value })} />
          <TextInput
            size="xs"
            label="Vendor"
            value={step.vendorName ?? ''}
            onChange={(e) => onChange({ vendorName: e.currentTarget.value })}
          />
          <Select
            size="xs"
            label="Kind"
            allowDeselect={false}
            data={['material', 'process', 'labour', 'hamali', 'transport', 'other']}
            value={step.kind}
            onChange={(v) => v && onChange({ kind: v as StepKind })}
          />
          <Select
            size="xs"
            label="Charged"
            allowDeselect={false}
            data={[
              { value: 'unit', label: 'Per unit' },
              { value: 'thousand', label: 'Per 1,000 units' },
              { value: 'lump', label: 'Lump sum' },
            ]}
            value={step.basis}
            onChange={(v) => v && onChange({ basis: v as Basis })}
          />
          {step.basis !== 'lump' && (
            <>
              <TextInput
                size="xs"
                label="Units formula"
                value={step.driver}
                error={driverError ?? undefined}
                onChange={(e) => onChange({ driver: e.currentTarget.value })}
              />
              <TextInput size="xs" label="Unit name" value={step.unitLabel} onChange={(e) => onChange({ unitLabel: e.currentTarget.value })} />
              <NumField label={step.basis === 'thousand' ? 'Rate per 1,000 ₹' : 'Rate per unit ₹'} value={step.rate} onChange={(v) => onChange({ rate: v ?? 0 })} />
            </>
          )}
          <NumField label={step.basis === 'lump' ? 'Amount ₹' : 'Fixed / setup ₹'} value={step.fixed} onChange={(v) => onChange({ fixed: v ?? 0 })} />
          <NumField label="Minimum charge ₹" value={step.minimum} onChange={(v) => onChange({ minimum: v ?? 0 })} />
          {step.basis !== 'lump' && (
            <>
              <NumField label="Round units up to" value={step.roundUnitsTo} onChange={(v) => onChange({ roundUnitsTo: v ?? 0 })} />
              <NumField label="Extra waste" suffix="%" value={step.extraWastePct} onChange={(v) => onChange({ extraWastePct: v ?? 0 })} />
            </>
          )}
          <Tooltip label="Leave empty to use the job's markup or margin">
            <div>
              <NumField label="Own markup/margin" suffix="%" allowEmpty value={step.pctOverride} onChange={(v) => onChange({ pctOverride: v })} />
            </div>
          </Tooltip>
          <TextInput
            size="xs"
            label="Note"
            style={{ gridColumn: 'span 2' }}
            value={step.note ?? ''}
            onChange={(e) => onChange({ note: e.currentTarget.value })}
          />
        </SimpleGrid>
      </Collapse>
    </Paper>
  )
}

export function StepList({
  steps,
  results,
  onChange,
  onMaterialAdded,
}: {
  steps: Step[]
  results: StepResult[] | undefined
  onChange: (steps: Step[]) => void
  onMaterialAdded: (m: Material) => void
}) {
  const [adding, setAdding] = useState(false)
  const enabledIds = steps.filter((s) => s.enabled).map((s) => s.id)
  const resultFor = (s: Step) => (s.enabled ? results?.[enabledIds.indexOf(s.id)] : undefined)

  const patch = (i: number, p: Partial<Step>) => onChange(steps.map((s, j) => (j === i ? { ...s, ...p } : s)))
  const move = (i: number, dir: -1 | 1) => {
    const next = [...steps]
    const j = i + dir
    if (j < 0 || j >= next.length) return
    ;[next[i], next[j]] = [next[j] as Step, next[i] as Step]
    onChange(next)
  }

  return (
    <Paper withBorder p="sm">
      <Group justify="space-between" mb="xs">
        <Title order={4}>Steps</Title>
        <Button size="xs" leftSection={<IconPlus size={14} />} onClick={() => setAdding(true)}>
          Add step
        </Button>
      </Group>
      <Stack gap={6}>
        {steps.map((s, i) => (
          <StepCard
            key={s.id}
            step={s}
            result={resultFor(s)}
            index={i}
            count={steps.length}
            onChange={(p) => patch(i, p)}
            onMove={(d) => move(i, d)}
            onDuplicate={() => onChange([...steps.slice(0, i + 1), { ...s, id: newId(), name: `${s.name} (copy)` }, ...steps.slice(i + 1)])}
            onDelete={() => onChange(steps.filter((_, j) => j !== i))}
          />
        ))}
        {steps.length === 0 && (
          <Text size="sm" c="dimmed" ta="center" py="md">
            No steps yet. Add paper, plates, printing, finishing, labour and transport one by one.
          </Text>
        )}
      </Stack>
      <AddStepModal
        opened={adding}
        onClose={() => setAdding(false)}
        onAdd={(step, material) => {
          onChange([...steps, step])
          if (material && (material.kind === 'paper' || material.kind === 'board')) onMaterialAdded(material)
        }}
      />
    </Paper>
  )
}
