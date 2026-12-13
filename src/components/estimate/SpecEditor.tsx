import { Badge, Group, NumberInput, Paper, Select, SimpleGrid, Text, TextInput, Title } from '@mantine/core'
import { useEffect, useState } from 'react'
import { jobVars } from '../../engine/calc'
import { n } from '../../engine/format'
import type { JobSpec } from '../../engine/types'

export function parseQuantities(text: string): number[] {
  const out = text
    .split(/[\s,;/]+/)
    .map((t) => Number(t.replace(/[^\d.]/g, '')))
    .filter((x) => Number.isFinite(x) && x > 0)
    .map((x) => Math.round(x))
  return [...new Set(out)].sort((a, b) => a - b)
}

function Num({
  label,
  value,
  onChange,
  min = 0,
  decimals = 2,
  suffix,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  min?: number
  decimals?: number
  suffix?: string
}) {
  return (
    <NumberInput
      size="sm"
      label={label}
      value={value}
      min={min}
      decimalScale={decimals}
      suffix={suffix}
      hideControls
      onChange={(v) => onChange(v === '' ? 0 : Number(v))}
    />
  )
}

export function SpecEditor({
  spec,
  onChange,
  focusQty,
  description,
  autoDescription,
  onDescription,
}: {
  spec: JobSpec
  onChange: (patch: Partial<JobSpec>) => void
  focusQty: number
  description: string
  autoDescription: string
  onDescription: (v: string) => void
}) {
  const [qtyText, setQtyText] = useState(spec.quantities.join(', '))
  useEffect(() => setQtyText(spec.quantities.join(', ')), [spec.quantities])
  const v = jobVars(spec, focusQty || spec.quantities[0] || 0)

  return (
    <Paper withBorder p="sm">
      <Title order={4} mb="xs">
        Job spec
      </Title>
      <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="xs" verticalSpacing="xs">
        <TextInput
          style={{ gridColumn: 'span 2' }}
          label="Quantities (pieces)"
          description="Separate with commas"
          value={qtyText}
          onChange={(e) => setQtyText(e.currentTarget.value)}
          onBlur={() => {
            const q = parseQuantities(qtyText)
            if (q.length) onChange({ quantities: q })
            else setQtyText(spec.quantities.join(', '))
          }}
        />
        <Num label="Ups (pieces per sheet)" value={spec.ups} min={1} decimals={0} onChange={(x) => onChange({ ups: Math.max(1, x) })} />
        <Num label="Forms" value={spec.forms} min={1} decimals={0} onChange={(x) => onChange({ forms: Math.max(1, x) })} />
        <Num label="Colours front" value={spec.coloursFront} decimals={0} onChange={(x) => onChange({ coloursFront: x })} />
        <Num label="Colours back" value={spec.coloursBack} decimals={0} onChange={(x) => onChange({ coloursBack: x })} />
        <Num label="Makeready sheets / plate" value={spec.makereadyPerPlate} decimals={0} onChange={(x) => onChange({ makereadyPerPlate: x })} />
        <Num label="Running spoilage" value={spec.spoilagePct} suffix="%" onChange={(x) => onChange({ spoilagePct: x })} />
        <Num label="Sheet width" value={spec.sheetW} onChange={(x) => onChange({ sheetW: x })} />
        <Num label="Sheet height" value={spec.sheetH} onChange={(x) => onChange({ sheetH: x })} />
        <Select
          size="sm"
          label="Sheet unit"
          data={[
            { value: 'in', label: 'inches' },
            { value: 'cm', label: 'cm' },
          ]}
          value={spec.sheetUnit}
          allowDeselect={false}
          onChange={(x) => x && onChange({ sheetUnit: x as JobSpec['sheetUnit'] })}
        />
        <Num label="Paper GSM" value={spec.gsm} decimals={0} onChange={(x) => onChange({ gsm: x })} />
        <TextInput
          style={{ gridColumn: '1 / -1' }}
          label="Specification shown to the client"
          placeholder={autoDescription || 'e.g. A4, 4+4 colour, 130 GSM art paper, matt lamination'}
          value={description}
          onChange={(e) => onDescription(e.currentTarget.value)}
        />
      </SimpleGrid>
      <Group gap={6} mt="sm">
        <Text size="xs" c="dimmed">
          At {n(v.qty ?? 0)} pcs:
        </Text>
        <Badge variant="default" size="sm">{n(v.net_sheets ?? 0)} net sheets</Badge>
        <Badge variant="default" size="sm">+{n(v.waste_sheets ?? 0)} waste</Badge>
        <Badge variant="default" size="sm">{n(v.plates ?? 0)} plates</Badge>
        <Badge variant="default" size="sm">{n(v.impressions ?? 0)} impressions</Badge>
        <Badge variant="default" size="sm">{n(v.kg ?? 0)} kg paper</Badge>
      </Group>
    </Paper>
  )
}
