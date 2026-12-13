import { Alert, Code, Group, Paper, Stack, Tabs, Text, Title } from '@mantine/core'
import { IconInfoCircle } from '@tabler/icons-react'
import { useMemo } from 'react'
import { type Column, RecordTable } from '../components/RecordTable'
import { useAppData } from '../data/AppData'
import type { BaseRecord, Collection, CollectionMap, CostFactor, Facility, Labour, Material, Rate, TransportPreset } from '../data/types'
import { JOB_VARIABLES } from '../engine/calc'
import { checkExpr, FUNCTION_NAMES } from '../engine/expr'
import { newId } from '../lib/store'

const KIND_OPTIONS = [
  { value: 'process', label: 'Process' },
  { value: 'material', label: 'Material' },
  { value: 'labour', label: 'Labour' },
  { value: 'hamali', label: 'Hamali' },
  { value: 'transport', label: 'Transport' },
  { value: 'other', label: 'Other' },
]

const BASIS_OPTIONS = [
  { value: 'unit', label: 'Per unit' },
  { value: 'thousand', label: 'Per 1,000' },
  { value: 'lump', label: 'Lump sum' },
]

export function FormulaHelp() {
  const { data } = useAppData()
  return (
    <Alert variant="light" icon={<IconInfoCircle size={18} />} title="Formulas" p="sm">
      <Text size="xs">
        A formula works out how many units a step is charged for. Names you can use:{' '}
        {JOB_VARIABLES.map((v, i) => (
          <span key={v.name}>
            {i > 0 && ', '}
            <Code title={v.help}>{v.name}</Code>
          </span>
        ))}
        {data.cost_factors.length > 0 && (
          <>
            ; your cost factors:{' '}
            {data.cost_factors.map((f, i) => (
              <span key={f.id}>
                {i > 0 && ', '}
                <Code>{f.key}</Code>
              </span>
            ))}
          </>
        )}
        . Functions: {FUNCTION_NAMES.join(', ')}. Example: <Code>ceil(qty / box_capacity)</Code>.
      </Text>
    </Alert>
  )
}

export function RateBookPage() {
  const { data, save, remove, isStale, factors } = useAppData()

  const knownNames = useMemo(() => [...JOB_VARIABLES.map((v) => v.name), ...Object.keys(factors)], [factors])
  const formulaCheck = (v: string) => (v.trim() ? checkExpr(v, knownNames) : null)

  const facilityOptions = useMemo(
    () => [
      { value: '', label: '(none)' },
      ...data.facilities.map((f) => ({ value: f.id, label: `${f.name}${f.unit ? `, ${f.unit}` : ''}` })),
    ],
    [data.facilities],
  )

  function table<K extends Collection>(
    c: K,
    name: string,
    columns: Column<CollectionMap[K]>[],
    makeNew: () => CollectionMap[K],
    bulkFields?: (keyof CollectionMap[K] & string)[],
  ) {
    return (
      <RecordTable<CollectionMap[K]>
        name={name}
        rows={data[c] as CollectionMap[K][]}
        columns={columns}
        makeNew={makeNew}
        onSave={(rows) => save(c, rows)}
        onDelete={(id) => remove(c, id)}
        isStale={isStale}
        bulkFields={bulkFields}
      />
    )
  }

  const staleCount = (['rates', 'materials', 'labour', 'transport_presets'] as const).reduce(
    (n, c) => n + (data[c] as BaseRecord[]).filter((r) => !r.sample && isStale(r)).length,
    0,
  )
  const sampleCount = (['facilities', 'rates', 'materials', 'labour', 'transport_presets', 'cost_factors'] as const).reduce(
    (n, c) => n + (data[c] as { sample?: boolean }[]).filter((r) => r.sample).length,
    0,
  )

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={2}>Rate book</Title>
      </Group>
      {sampleCount > 0 && (
        <Alert color="orange" variant="light" p="sm">
          <Text size="sm">
            {sampleCount} entries are sample values marked <b>Sample</b>. Edit or delete them before giving real quotes;
            the badge goes away once a row is edited.
          </Text>
        </Alert>
      )}
      {staleCount > 0 && (
        <Alert color="yellow" variant="light" p="sm">
          <Text size="sm">{staleCount} rates have not been updated for a while and are marked "Check rate".</Text>
        </Alert>
      )}
      <Paper withBorder p="sm">
        <Tabs defaultValue="rates" keepMounted={false}>
          <Tabs.List mb="sm" style={{ flexWrap: 'nowrap', overflowX: 'auto' }}>
            <Tabs.Tab value="rates">Rates</Tabs.Tab>
            <Tabs.Tab value="facilities">Facilities</Tabs.Tab>
            <Tabs.Tab value="materials">Materials</Tabs.Tab>
            <Tabs.Tab value="labour">Labour & hamali</Tabs.Tab>
            <Tabs.Tab value="transport">Transport</Tabs.Tab>
            <Tabs.Tab value="factors">Cost factors</Tabs.Tab>
          </Tabs.List>

          <Tabs.Panel value="rates">
            <Text size="sm" c="dimmed" mb="xs">
              What each facility charges for a process. Fixed is a setup charge per job; rate is per unit or per
              1,000 units; minimum is the least the vendor bills.
            </Text>
            {table<'rates'>(
              'rates',
              'Rates',
              [
                { key: 'process', label: 'Process', type: 'text', width: 220 },
                { key: 'facilityId', label: 'Facility', type: 'select', options: facilityOptions, width: 200 },
                { key: 'kind', label: 'Kind', type: 'select', options: KIND_OPTIONS, width: 110 },
                { key: 'basis', label: 'Charged', type: 'select', options: BASIS_OPTIONS, width: 110 },
                { key: 'unitLabel', label: 'Unit', type: 'text', width: 100, placeholder: 'sheet' },
                { key: 'rate', label: 'Rate ₹', type: 'number' },
                { key: 'fixed', label: 'Fixed ₹', type: 'number' },
                { key: 'minimum', label: 'Minimum ₹', type: 'number' },
                { key: 'driver', label: 'Units formula', type: 'text', width: 170, validate: formulaCheck },
                { key: 'roundUnitsTo', label: 'Round units to', type: 'number', width: 90 },
                { key: 'wastePct', label: 'Extra waste %', type: 'number', width: 80 },
                { key: 'notes', label: 'Notes', type: 'text', width: 180 },
              ],
              (): Rate => ({
                id: newId(),
                facilityId: '',
                process: 'New process',
                kind: 'process',
                basis: 'unit',
                unitLabel: 'sheet',
                driver: 'net_sheets',
                rate: 0,
                fixed: 0,
                minimum: 0,
                roundUnitsTo: 0,
                wastePct: 0,
                notes: '',
              }),
              ['rate', 'fixed', 'minimum'],
            )}
            <div style={{ marginTop: 12 }}>
              <FormulaHelp />
            </div>
          </Tabs.Panel>

          <Tabs.Panel value="facilities">
            <Text size="sm" c="dimmed" mb="xs">
              Printers and finishers you send work to, by estate and unit number.
            </Text>
            {table<'facilities'>(
              'facilities',
              'Facilities',
              [
                { key: 'name', label: 'Name', type: 'text', width: 200 },
                { key: 'estate', label: 'Estate', type: 'text', width: 120 },
                { key: 'unit', label: 'Unit', type: 'text', width: 90 },
                { key: 'processes', label: 'Processes', type: 'text', width: 200 },
                { key: 'contact', label: 'Contact', type: 'text', width: 140 },
                { key: 'phone', label: 'Phone', type: 'text', width: 130 },
                { key: 'gstin', label: 'GSTIN', type: 'text', width: 160 },
                { key: 'notes', label: 'Notes', type: 'text', width: 180 },
              ],
              (): Facility => ({
                id: newId(),
                name: 'New facility',
                estate: '',
                unit: '',
                contact: '',
                phone: '',
                gstin: '',
                processes: '',
                notes: '',
              }),
            )}
          </Tabs.Panel>

          <Tabs.Panel value="materials">
            <Text size="sm" c="dimmed" mb="xs">
              Paper, board and other materials. Paper priced per kg uses the sheet size and GSM in the estimate to work
              out the weight.
            </Text>
            {table<'materials'>(
              'materials',
              'Materials',
              [
                { key: 'name', label: 'Name', type: 'text', width: 220 },
                {
                  key: 'kind',
                  label: 'Kind',
                  type: 'select',
                  width: 100,
                  options: ['paper', 'board', 'plate', 'film', 'other'].map((v) => ({ value: v, label: v })),
                },
                { key: 'sheetW', label: 'Sheet W', type: 'number', width: 70 },
                { key: 'sheetH', label: 'Sheet H', type: 'number', width: 70 },
                {
                  key: 'sheetUnit',
                  label: 'In/cm',
                  type: 'select',
                  width: 80,
                  options: [
                    { value: 'in', label: 'in' },
                    { value: 'cm', label: 'cm' },
                  ],
                },
                { key: 'gsm', label: 'GSM', type: 'number', width: 70 },
                {
                  key: 'priceBasis',
                  label: 'Priced per',
                  type: 'select',
                  width: 100,
                  options: [
                    { value: 'kg', label: 'kg' },
                    { value: 'sheet', label: 'sheet' },
                    { value: 'ream', label: 'ream (500)' },
                    { value: 'piece', label: 'piece' },
                  ],
                },
                { key: 'rate', label: 'Rate ₹', type: 'number' },
                { key: 'supplier', label: 'Mill / supplier', type: 'text', width: 160 },
                { key: 'notes', label: 'Notes', type: 'text', width: 180 },
              ],
              (): Material => ({
                id: newId(),
                name: 'New paper',
                kind: 'paper',
                sheetW: 23,
                sheetH: 36,
                sheetUnit: 'in',
                gsm: 130,
                priceBasis: 'kg',
                rate: 0,
                supplier: '',
                notes: '',
              }),
              ['rate'],
            )}
          </Tabs.Panel>

          <Tabs.Panel value="labour">
            <Text size="sm" c="dimmed" mb="xs">
              Labour you call in, and hamali for loading and moving within the estate.
            </Text>
            {table<'labour'>(
              'labour',
              'Labour',
              [
                { key: 'name', label: 'Name', type: 'text', width: 200 },
                {
                  key: 'kind',
                  label: 'Kind',
                  type: 'select',
                  width: 110,
                  options: [
                    { value: 'labour', label: 'Labour' },
                    { value: 'hamali', label: 'Hamali' },
                  ],
                },
                {
                  key: 'basis',
                  label: 'Per',
                  type: 'select',
                  width: 100,
                  options: ['day', 'hour', 'piece', 'load'].map((v) => ({ value: v, label: v })),
                },
                { key: 'rate', label: 'Rate ₹', type: 'number' },
                { key: 'minimum', label: 'Minimum ₹', type: 'number' },
                { key: 'notes', label: 'Notes', type: 'text', width: 220 },
              ],
              (): Labour => ({ id: newId(), name: 'New labour', kind: 'labour', basis: 'day', rate: 0, minimum: 0, notes: '' }),
              ['rate', 'minimum'],
            )}
          </Tabs.Panel>

          <Tabs.Panel value="transport">
            <Text size="sm" c="dimmed" mb="xs">
              Typical amounts by vehicle or service. In an estimate they are lump sums you can change per job; the
              actual amount is entered when the job closes.
            </Text>
            {table<'transport_presets'>(
              'transport_presets',
              'Transport',
              [
                { key: 'name', label: 'Vehicle or service', type: 'text', width: 220 },
                { key: 'amount', label: 'Typical ₹', type: 'number' },
                { key: 'notes', label: 'Notes', type: 'text', width: 260 },
              ],
              (): TransportPreset => ({ id: newId(), name: 'New vehicle', amount: 0, notes: '' }),
              ['amount'],
            )}
          </Tabs.Panel>

          <Tabs.Panel value="factors">
            <Text size="sm" c="dimmed" mb="xs">
              Named numbers you can use in any formula, such as pieces per packing box. Names: letters, digits and _
              only.
            </Text>
            {table<'cost_factors'>(
              'cost_factors',
              'Cost factors',
              [
                {
                  key: 'key',
                  label: 'Name in formulas',
                  type: 'text',
                  width: 170,
                  validate: (v) =>
                    !/^[A-Za-z_][A-Za-z0-9_]*$/.test(v)
                      ? 'Letters, digits and _ only'
                      : JOB_VARIABLES.some((j) => j.name === v)
                        ? 'This name is already used by the job'
                        : null,
                },
                { key: 'label', label: 'Description', type: 'text', width: 220 },
                { key: 'value', label: 'Value', type: 'number' },
                { key: 'unit', label: 'Unit', type: 'text', width: 90 },
                { key: 'notes', label: 'Notes', type: 'text', width: 200 },
              ],
              (): CostFactor => ({ id: newId(), key: 'new_factor', label: '', value: 0, unit: '', notes: '' }),
              ['value'],
            )}
          </Tabs.Panel>
        </Tabs>
      </Paper>
    </Stack>
  )
}
