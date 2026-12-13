import { Badge, Button, Group, NumberInput, Paper, Select, SimpleGrid, Stack, Text, Textarea, TextInput, Title } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useEffect, useState, type ReactNode } from 'react'
import { useAppData } from '../data/AppData'
import type { Settings } from '../data/types'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Paper withBorder p="sm">
      <Title order={4} mb="xs">
        {title}
      </Title>
      <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="xs">
        {children}
      </SimpleGrid>
    </Paper>
  )
}

export function SettingsPage() {
  const { settings, save, store } = useAppData()
  const [d, setD] = useState<Settings>(settings)
  useEffect(() => setD(settings), [settings])
  const dirty = JSON.stringify(d) !== JSON.stringify(settings)

  const text = (key: keyof Settings, label: string, placeholder?: string) => (
    <TextInput
      label={label}
      placeholder={placeholder}
      value={String(d[key] ?? '')}
      onChange={(e) => setD({ ...d, [key]: e.currentTarget.value })}
    />
  )
  const num = (key: keyof Settings, label: string, suffix?: string, description?: string) => (
    <NumberInput
      label={label}
      description={description}
      suffix={suffix}
      decimalScale={2}
      min={0}
      value={Number(d[key] ?? 0)}
      onChange={(v) => setD({ ...d, [key]: v === '' ? 0 : Number(v) })}
    />
  )

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Title order={2}>Settings</Title>
        <Button
          disabled={!dirty}
          onClick={async () => {
            if (await save('settings', d)) notifications.show({ color: 'teal', message: 'Settings saved' })
          }}
        >
          Save settings
        </Button>
      </Group>

      <Section title="Company (shown on quotes)">
        {text('company', 'Company name')}
        {text('phone', 'Phone')}
        {text('email', 'Email')}
        {text('gstin', 'GSTIN')}
        <Textarea
          label="Address"
          autosize
          minRows={2}
          value={d.address}
          onChange={(e) => setD({ ...d, address: e.currentTarget.value })}
          style={{ gridColumn: 'span 2' }}
        />
      </Section>

      <Section title="Pricing defaults for new estimates">
        <Select
          label="Pricing mode"
          allowDeselect={false}
          data={[
            { value: 'markup', label: 'Markup on cost' },
            { value: 'margin', label: 'Margin on price' },
          ]}
          value={d.defaultMode}
          onChange={(v) => v && setD({ ...d, defaultMode: v as Settings['defaultMode'] })}
        />
        {num('defaultPct', d.defaultMode === 'markup' ? 'Default markup' : 'Default margin', '%')}
        {num('bufferPct', 'Hidden buffer', '%')}
        {num('gstPct', 'GST', '%', 'Confirm the right rate per job with your CA')}
        <Select
          label="Quote the client"
          allowDeselect={false}
          data={[
            { value: 'piece', label: 'Per piece' },
            { value: 'thousand', label: 'Per 1,000' },
            { value: 'lump', label: 'Lump sum' },
          ]}
          value={d.quoteBasis}
          onChange={(v) => v && setD({ ...d, quoteBasis: v as Settings['quoteBasis'] })}
        />
        {num('roundPiece', 'Round per-piece rate up to', ' ₹')}
        {num('roundThousand', 'Round per-1,000 rate up to', ' ₹')}
        {num('roundLump', 'Round lump sums up to', ' ₹')}
      </Section>

      <Section title="Quote terms">
        {text('deliveryDays', 'Delivery')}
        {text('paymentTerms', 'Payment terms')}
        {num('validDays', 'Quote valid for', ' days')}
        {text('quotePrefix', 'Quote number prefix', 'Q-')}
        <TextInput
          label="Footer on PDF quotes"
          value={d.quoteFooter}
          onChange={(e) => setD({ ...d, quoteFooter: e.currentTarget.value })}
          style={{ gridColumn: 'span 2' }}
        />
      </Section>

      <Section title="Production defaults">
        {num('makereadyPerPlate', 'Makeready sheets per plate')}
        {num('spoilagePct', 'Running spoilage', '%')}
        {num('staleDays', 'Flag rates older than', ' days')}
      </Section>

      <Paper withBorder p="sm">
        <Group gap="xs">
          <Text size="sm">Data is stored in</Text>
          <Badge color={store.kind === 'supabase' ? 'teal' : 'orange'}>
            {store.kind === 'supabase' ? 'Supabase (synced across devices)' : 'this browser only (demo)'}
          </Badge>
        </Group>
      </Paper>
    </Stack>
  )
}
