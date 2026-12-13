import { Badge, Button, Group, Modal, ScrollArea, Stack, Text, TextInput, UnstyledButton } from '@mantine/core'
import { IconPlus, IconSearch } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useAppData } from '../../data/AppData'
import { blankStep, labourToStep, materialToStep, rateToStep, transportToStep } from '../../data/steps'
import type { Material } from '../../data/types'
import { money } from '../../engine/format'
import type { Step } from '../../engine/types'

interface Option {
  key: string
  group: string
  title: string
  detail: string
  sample?: boolean
  make: () => Step
  material?: Material
}

export function AddStepModal({
  opened,
  onClose,
  onAdd,
}: {
  opened: boolean
  onClose: () => void
  onAdd: (step: Step, material?: Material) => void
}) {
  const { data } = useAppData()
  const [q, setQ] = useState('')

  const options = useMemo<Option[]>(() => {
    const fac = (id: string) => data.facilities.find((f) => f.id === id)
    const per = (basis: string, unit: string) => (basis === 'thousand' ? `per 1,000 ${unit}s` : basis === 'lump' ? 'lump sum' : `per ${unit}`)
    return [
      ...data.rates.map((r) => ({
        key: `r${r.id}`,
        group: 'Rates',
        title: r.process,
        detail: `${fac(r.facilityId)?.name ?? 'No facility'} · ${money(r.rate)} ${per(r.basis, r.unitLabel)}${r.minimum ? ` · min ${money(r.minimum)}` : ''}`,
        sample: r.sample,
        make: () => rateToStep(r, data.facilities),
      })),
      ...data.materials.map((m) => ({
        key: `m${m.id}`,
        group: 'Materials',
        title: m.name,
        detail: `${money(m.rate)} per ${m.priceBasis}${m.supplier ? ` · ${m.supplier}` : ''}`,
        sample: m.sample,
        make: () => materialToStep(m),
        material: m,
      })),
      ...data.labour.map((l) => ({
        key: `l${l.id}`,
        group: 'Labour & hamali',
        title: l.name,
        detail: `${money(l.rate)} per ${l.basis}`,
        sample: l.sample,
        make: () => labourToStep(l),
      })),
      ...data.transport_presets.map((t) => ({
        key: `t${t.id}`,
        group: 'Transport',
        title: t.name,
        detail: `about ${money(t.amount)}`,
        sample: t.sample,
        make: () => transportToStep(t),
      })),
    ]
  }, [data])

  const shown = options.filter((o) => {
    const s = q.trim().toLowerCase()
    return !s || o.title.toLowerCase().includes(s) || o.detail.toLowerCase().includes(s) || o.group.toLowerCase().includes(s)
  })
  const groups = [...new Set(shown.map((o) => o.group))]

  const close = () => {
    setQ('')
    onClose()
  }

  return (
    <Modal opened={opened} onClose={close} title="Add a step" size="lg" fullScreen={window.innerWidth < 600}>
      <Stack gap="sm">
        <Group gap="xs" wrap="nowrap">
          <TextInput
            style={{ flex: 1 }}
            leftSection={<IconSearch size={16} />}
            placeholder="Search rates, paper, labour, transport"
            value={q}
            onChange={(e) => setQ(e.currentTarget.value)}
            data-autofocus
          />
          <Button
            variant="default"
            leftSection={<IconPlus size={16} />}
            onClick={() => {
              onAdd(blankStep())
              close()
            }}
          >
            Blank step
          </Button>
        </Group>
        <ScrollArea.Autosize mah="65vh">
          <Stack gap="md">
            {groups.map((g) => (
              <div key={g}>
                <Text size="xs" fw={700} c="dimmed" tt="uppercase" mb={4}>
                  {g}
                </Text>
                <Stack gap={2}>
                  {shown
                    .filter((o) => o.group === g)
                    .map((o) => (
                      <UnstyledButton
                        key={o.key}
                        p="xs"
                        style={{ borderRadius: 6, border: '1px solid var(--mantine-color-gray-3)' }}
                        onClick={() => {
                          onAdd(o.make(), o.material)
                          close()
                        }}
                      >
                        <Group justify="space-between" wrap="nowrap">
                          <div>
                            <Text size="sm" fw={600}>
                              {o.title}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {o.detail}
                            </Text>
                          </div>
                          {o.sample && (
                            <Badge size="xs" color="orange" variant="light">
                              Sample
                            </Badge>
                          )}
                        </Group>
                      </UnstyledButton>
                    ))}
                </Stack>
              </div>
            ))}
            {shown.length === 0 && (
              <Text size="sm" c="dimmed" ta="center">
                Nothing matches. Add it to the rate book, or use a blank step.
              </Text>
            )}
          </Stack>
        </ScrollArea.Autosize>
      </Stack>
    </Modal>
  )
}
