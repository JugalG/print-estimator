import { Alert, Button, Card, Group, SimpleGrid, Stack, Text, Title } from '@mantine/core'
import { IconAlertTriangle, IconBook2, IconFileInvoice, IconPlus } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { useAppData } from '../data/AppData'
import { dateIN, money } from '../engine/format'
import { useEstimateSummary } from './EstimatesPage'

export function HomePage() {
  const { data, isStale, settings } = useAppData()
  const summary = useEstimateSummary()
  const recent = [...data.estimates].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')).slice(0, 5)

  const priced = [...data.rates, ...data.materials, ...data.labour, ...data.transport_presets]
  const samples = priced.filter((r) => r.sample).length
  const stale = priced.filter((r) => !r.sample && isStale(r)).length

  return (
    <Stack gap="md">
      <Group justify="space-between" align="flex-end">
        <div>
          <Title order={2}>Home</Title>
          <Text c="dimmed" size="sm">
            {settings.company}
          </Text>
        </div>
        <Button component={Link} to="/estimates/new" size="md" leftSection={<IconPlus size={18} />}>
          New estimate
        </Button>
      </Group>

      {samples > 0 && (
        <Alert color="orange" variant="light" icon={<IconAlertTriangle size={18} />} title="Sample rates in use">
          <Text size="sm">
            {samples} rates in the rate book are sample values. Replace them with real vendor rates before quoting a client.
          </Text>
          <Button component={Link} to="/rates" size="xs" variant="light" color="orange" mt="xs">
            Open rate book
          </Button>
        </Alert>
      )}
      {stale > 0 && (
        <Alert color="yellow" variant="light" icon={<IconAlertTriangle size={18} />}>
          <Text size="sm">
            {stale} rates were last updated more than {settings.staleDays} days ago. Check them with vendors.
          </Text>
        </Alert>
      )}

      <SimpleGrid cols={{ base: 1, sm: 2 }}>
        <Card withBorder>
          <Group justify="space-between" mb="xs">
            <Text fw={700}>Recent estimates</Text>
            <IconFileInvoice size={18} />
          </Group>
          <Stack gap={6}>
            {recent.map((e) => {
              const r = summary(e)
              return (
                <Link key={e.id} to={`/estimates/${e.id}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                <Group justify="space-between" wrap="nowrap">
                  <div style={{ minWidth: 0 }}>
                    <Text size="sm" fw={600} truncate>
                      {e.number || 'draft'} · {e.title || 'Untitled'}
                    </Text>
                    <Text size="xs" c="dimmed" truncate>
                      {e.client || '—'} · {e.updatedAt ? dateIN(new Date(e.updatedAt)) : ''}
                    </Text>
                  </div>
                  <Text size="sm" className="num">
                    {r ? money(r.price) : ''}
                  </Text>
                </Group>
                </Link>
              )
            })}
            {recent.length === 0 && (
              <Text size="sm" c="dimmed">
                No estimates yet.
              </Text>
            )}
          </Stack>
          <Button component={Link} to="/estimates" variant="subtle" size="xs" mt="sm">
            All estimates
          </Button>
        </Card>
        <Card withBorder>
          <Group justify="space-between" mb="xs">
            <Text fw={700}>Rate book</Text>
            <IconBook2 size={18} />
          </Group>
          <Stack gap={4}>
            <Text size="sm">{data.facilities.length} facilities</Text>
            <Text size="sm">{data.rates.length} process rates</Text>
            <Text size="sm">{data.materials.length} materials</Text>
            <Text size="sm">
              {data.labour.length} labour and hamali rates, {data.transport_presets.length} transport presets
            </Text>
          </Stack>
          <Button component={Link} to="/rates" variant="subtle" size="xs" mt="sm">
            Edit rates
          </Button>
        </Card>
      </SimpleGrid>
    </Stack>
  )
}
