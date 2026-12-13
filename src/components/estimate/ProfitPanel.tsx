import {
  Alert,
  Button,
  Divider,
  Group,
  NumberInput,
  Paper,
  SegmentedControl,
  Select,
  SimpleGrid,
  Slider,
  Stack,
  Table,
  Text,
  Title,
} from '@mantine/core'
import { useState } from 'react'
import { solveTarget, type CalcInput, type TargetResult } from '../../engine/calc'
import { money, money2, n, pct } from '../../engine/format'
import type { Pricing, QuantityResult, QuoteBasis, TargetKind } from '../../engine/types'

function Stat({ label, value, color, big }: { label: string; value: string; color?: string; big?: boolean }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text fw={700} size={big ? 'xl' : 'md'} c={color} className="num" data-stat={label}>
        {value}
      </Text>
    </div>
  )
}

export function QuantitySwitch({ results, focusQty, onFocus }: { results: QuantityResult[]; focusQty: number; onFocus: (q: number) => void }) {
  if (results.length < 2) return null
  return (
    <SegmentedControl
      size="xs"
      fullWidth
      value={String(focusQty)}
      onChange={(v) => onFocus(Number(v))}
      data={results.map((r) => ({ value: String(r.qty), label: n(r.qty) }))}
    />
  )
}

/** Cost, price and profit for one quantity, with every pricing control. */
export function ProfitPanel({
  input,
  results,
  focus,
  onFocus,
  onPricing,
}: {
  input: CalcInput
  results: QuantityResult[]
  focus: QuantityResult | undefined
  onFocus: (q: number) => void
  onPricing: (p: Partial<Pricing>) => void
}) {
  const p = input.pricing
  const [targetKind, setTargetKind] = useState<TargetKind>('piece')
  const [targetValue, setTargetValue] = useState<number | ''>('')
  const [target, setTarget] = useState<TargetResult | null>(null)

  const roundingKey: Record<QuoteBasis, keyof Pricing> = { piece: 'roundPiece', thousand: 'roundThousand', lump: 'roundLump' }
  const rk = roundingKey[p.quoteBasis]
  const loss = focus && focus.profit < 0

  return (
    <Paper withBorder p="sm">
      <Stack gap="sm">
        <Title order={4}>Price and profit</Title>
        <QuantitySwitch results={results} focusQty={focus?.qty ?? 0} onFocus={onFocus} />
        {focus ? (
          <>
            <SimpleGrid cols={2} spacing="xs" verticalSpacing="xs">
              <Stat label={`Price for ${n(focus.qty)} pcs (before GST)`} value={money(focus.price)} big />
              <Stat
                label={p.quoteBasis === 'thousand' ? 'Per 1,000' : 'Per piece'}
                value={p.quoteBasis === 'thousand' ? money(focus.perThousand) : money2(focus.perPiece)}
                big
              />
              <Stat label="Cost" value={money(focus.cost)} />
              <Stat label="Profit" value={money(focus.profit)} color={loss ? 'red' : 'teal.7'} />
              <Stat label="Margin on price" value={pct(focus.marginPct)} color={loss ? 'red' : undefined} />
              <Stat label="Markup on cost" value={pct(focus.markupPct)} color={loss ? 'red' : undefined} />
            </SimpleGrid>
            <Text size="xs" c="dimmed">
              Fixed charges and minimums {money(focus.fixedCost)} · charged per unit {money(focus.variableCost)}
              {focus.buffer ? ` · buffer ${money(focus.buffer)}` : ''} · GST {money(focus.gst)} · total with GST{' '}
              {money(focus.grandTotal)}
            </Text>
            {focus.errors.length > 0 && (
              <Alert color="red" p="xs">
                <Text size="xs">{focus.errors.join('; ')}</Text>
              </Alert>
            )}
          </>
        ) : (
          <Text size="sm" c="dimmed">
            Enter a quantity to see the price.
          </Text>
        )}

        <Divider />

        <SegmentedControl
          size="xs"
          fullWidth
          value={p.mode}
          onChange={(v) => onPricing({ mode: v as Pricing['mode'] })}
          data={[
            { value: 'markup', label: 'Markup on cost' },
            { value: 'margin', label: 'Margin on price' },
          ]}
        />
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <NumberInput
            size="sm"
            label={p.mode === 'markup' ? 'Markup' : 'Margin'}
            suffix="%"
            w={110}
            decimalScale={2}
            min={0}
            max={p.mode === 'margin' ? 95 : 1000}
            value={p.pct}
            onChange={(v) => onPricing({ pct: v === '' ? 0 : Number(v) })}
          />
          <Slider
            style={{ flex: 1 }}
            mb={10}
            min={0}
            max={p.mode === 'margin' ? 60 : 100}
            step={0.5}
            value={Math.min(p.pct, p.mode === 'margin' ? 60 : 100)}
            onChange={(v) => onPricing({ pct: v })}
            label={(v) => `${v}%`}
          />
        </Group>
        <SimpleGrid cols={2} spacing="xs">
          <NumberInput
            size="xs"
            label="Hidden buffer"
            description="Added to cost before markup"
            suffix="%"
            decimalScale={2}
            min={0}
            value={p.bufferPct}
            onChange={(v) => onPricing({ bufferPct: v === '' ? 0 : Number(v) })}
          />
          <NumberInput
            size="xs"
            label="GST"
            description="Shown separately"
            suffix="%"
            decimalScale={2}
            min={0}
            value={p.gstPct}
            onChange={(v) => onPricing({ gstPct: v === '' ? 0 : Number(v) })}
          />
          <Select
            size="xs"
            label="Quote the client"
            allowDeselect={false}
            data={[
              { value: 'piece', label: 'Per piece' },
              { value: 'thousand', label: 'Per 1,000' },
              { value: 'lump', label: 'Lump sum' },
            ]}
            value={p.quoteBasis}
            onChange={(v) => v && onPricing({ quoteBasis: v as QuoteBasis })}
          />
          <NumberInput
            size="xs"
            label="Round up to"
            description={p.quoteBasis === 'piece' ? '₹ per piece' : p.quoteBasis === 'thousand' ? '₹ per 1,000' : '₹ total'}
            decimalScale={2}
            min={0}
            value={p[rk] as number}
            onChange={(v) => onPricing({ [rk]: v === '' ? 0 : Number(v) } as Partial<Pricing>)}
          />
        </SimpleGrid>

        <Divider label="Work back from a target" labelPosition="left" />
        <Group gap="xs" align="flex-end" wrap="nowrap">
          <Select
            size="xs"
            w={150}
            allowDeselect={false}
            data={[
              { value: 'piece', label: 'Price per piece' },
              { value: 'thousand', label: 'Price per 1,000' },
              { value: 'total', label: 'Total price' },
              { value: 'profit', label: 'Profit ₹' },
            ]}
            value={targetKind}
            onChange={(v) => {
              setTargetKind(v as TargetKind)
              setTarget(null)
            }}
          />
          <NumberInput
            size="xs"
            style={{ flex: 1 }}
            prefix="₹"
            decimalScale={2}
            min={0}
            value={targetValue}
            onChange={(v) => {
              setTargetValue(v === '' ? '' : Number(v))
              setTarget(null)
            }}
          />
          <Button
            size="xs"
            variant="light"
            disabled={targetValue === '' || !focus}
            onClick={() => focus && setTarget(solveTarget(input, focus.qty, targetKind, Number(targetValue)))}
          >
            Find %
          </Button>
        </Group>
        {target && (
          <Alert color={target.ok ? (target.message ? 'orange' : 'teal') : 'red'} p="xs">
            {target.ok ? (
              <Group justify="space-between" gap="xs">
                <Text size="xs">
                  Needs markup {pct(target.markupPct ?? 0)} (margin {pct(target.marginPct ?? 0)}) at {n(focus?.qty ?? 0)} pcs.
                  {target.message ? ` ${target.message}.` : ''} Rounding may add a little.
                </Text>
                <Button
                  size="compact-xs"
                  onClick={() => {
                    onPricing({ pct: Math.round((target.pct ?? 0) * 100) / 100 })
                    setTarget(null)
                  }}
                >
                  Apply
                </Button>
              </Group>
            ) : (
              <Text size="xs">{target.message}</Text>
            )}
          </Alert>
        )}
      </Stack>
    </Paper>
  )
}

export function QuantityTable({
  results,
  focusQty,
  onFocus,
  basis,
}: {
  results: QuantityResult[]
  focusQty: number
  onFocus: (q: number) => void
  basis: QuoteBasis
}) {
  if (results.length === 0) return null
  return (
    <Paper withBorder p="sm">
      <Title order={4} mb="xs">
        All quantities
      </Title>
      <Table.ScrollContainer minWidth={320}>
        <Table highlightOnHover verticalSpacing={4} horizontalSpacing={6} fz="sm">
          <Table.Thead>
            <Table.Tr>
              <Table.Th>Qty</Table.Th>
              <Table.Th ta="right">Price</Table.Th>
              <Table.Th ta="right">{basis === 'thousand' ? 'Per 1,000' : 'Per pc'}</Table.Th>
              <Table.Th ta="right">Profit</Table.Th>
              <Table.Th ta="right">Margin</Table.Th>
            </Table.Tr>
          </Table.Thead>
          <Table.Tbody>
            {results.map((r) => (
              <Table.Tr
                key={r.qty}
                onClick={() => onFocus(r.qty)}
                style={{ cursor: 'pointer' }}
                bg={r.qty === focusQty ? 'var(--mantine-color-indigo-0)' : undefined}
              >
                <Table.Td className="num" fw={600}>
                  {n(r.qty)}
                </Table.Td>
                <Table.Td ta="right" className="num" fw={600}>
                  {money(r.price)}
                </Table.Td>
                <Table.Td ta="right" className="num">
                  {basis === 'thousand' ? money(r.perThousand) : money2(r.perPiece)}
                </Table.Td>
                <Table.Td ta="right" className="num" c={r.profit < 0 ? 'red' : 'teal.7'}>
                  {money(r.profit)}
                </Table.Td>
                <Table.Td ta="right" className="num">
                  {pct(r.marginPct)}
                </Table.Td>
              </Table.Tr>
            ))}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
    </Paper>
  )
}
