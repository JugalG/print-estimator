import { Button, Group, Paper, ScrollArea, Select, Table, Tabs, Text, Title } from '@mantine/core'
import { IconBrandWhatsapp, IconCopy, IconMail, IconPrinter } from '@tabler/icons-react'
import { useMemo, useState } from 'react'
import { useAppData } from '../../data/AppData'
import { internalSheetText, renderMessage } from '../../data/messages'
import type { Estimate } from '../../data/types'
import { money, n, units } from '../../engine/format'
import type { QuantityResult } from '../../engine/types'
import { copyText, openEmail, shareToWhatsApp } from '../../lib/share'

export function OutputPanel({
  estimate,
  results,
  focus,
  onPrint,
}: {
  estimate: Estimate
  results: QuantityResult[]
  focus: QuantityResult | undefined
  onPrint: (kind: 'client' | 'internal') => void
}) {
  const { data, settings } = useAppData()
  const templates = data.message_templates
  const defaultId = templates.find((t) => t.channel === 'whatsapp' && t.isDefault)?.id ?? templates[0]?.id ?? null
  const [templateId, setTemplateId] = useState<string | null>(defaultId)
  const template = templates.find((t) => t.id === templateId) ?? templates[0]

  const message = useMemo(
    () => (template ? renderMessage(template, estimate, results, settings) : { subject: '', body: '' }),
    [template, estimate, results, settings],
  )
  const internal = useMemo(() => (focus ? internalSheetText(estimate, focus) : ''), [estimate, focus])
  const enabledSteps = estimate.steps.filter((s) => s.enabled)

  return (
    <Paper withBorder p="sm">
      <Tabs defaultValue="client">
        <Tabs.List mb="sm">
          <Tabs.Tab value="client">Client quote</Tabs.Tab>
          <Tabs.Tab value="internal">Internal sheet</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="client">
          <Group justify="space-between" mb="xs" gap="xs">
            <Select
              size="xs"
              w={240}
              label="Message template"
              allowDeselect={false}
              data={templates.map((t) => ({ value: t.id, label: t.name }))}
              value={template?.id ?? null}
              onChange={setTemplateId}
            />
          </Group>
          {template?.channel === 'email' && (
            <Text size="sm" mb={4}>
              <b>Subject:</b> {message.subject}
            </Text>
          )}
          <Paper bg="gray.0" p="sm" withBorder>
            <pre className="message-preview">{message.body}</pre>
          </Paper>
          <Group gap="xs" mt="sm">
            <Button size="sm" leftSection={<IconCopy size={16} />} onClick={() => copyText(message.body, 'Message')}>
              Copy
            </Button>
            <Button size="sm" color="green" leftSection={<IconBrandWhatsapp size={16} />} onClick={() => shareToWhatsApp(message.body)}>
              WhatsApp
            </Button>
            <Button size="sm" variant="default" leftSection={<IconMail size={16} />} onClick={() => openEmail(message.subject || estimate.title, message.body)}>
              Email
            </Button>
            <Button size="sm" variant="default" leftSection={<IconPrinter size={16} />} onClick={() => onPrint('client')}>
              Quote PDF
            </Button>
          </Group>
        </Tabs.Panel>

        <Tabs.Panel value="internal">
          {focus ? (
            <>
              <Title order={5} mb="xs">
                Cost build-up for {n(focus.qty)} pcs
              </Title>
              <ScrollArea>
                <Table fz="sm" verticalSpacing={4} miw={520}>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Step</Table.Th>
                      <Table.Th>Vendor</Table.Th>
                      <Table.Th ta="right">Units</Table.Th>
                      <Table.Th ta="right">Cost</Table.Th>
                      <Table.Th ta="right">%</Table.Th>
                      <Table.Th ta="right">Price</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {focus.steps.map((r, i) => (
                      <Table.Tr key={r.stepId}>
                        <Table.Td>{r.name}</Table.Td>
                        <Table.Td c="dimmed">{enabledSteps[i]?.vendorName ?? ''}</Table.Td>
                        <Table.Td ta="right" className="num">
                          {enabledSteps[i]?.basis === 'lump' ? 'lump' : units(r.units, enabledSteps[i]?.unitLabel ?? '')}
                        </Table.Td>
                        <Table.Td ta="right" className="num">
                          {money(r.cost)}
                          {r.minimumApplied ? ' (min)' : ''}
                        </Table.Td>
                        <Table.Td ta="right" className="num">
                          {r.pct}
                        </Table.Td>
                        <Table.Td ta="right" className="num">
                          {money(r.price)}
                        </Table.Td>
                      </Table.Tr>
                    ))}
                    <Table.Tr fw={700}>
                      <Table.Td colSpan={3}>Total</Table.Td>
                      <Table.Td ta="right" className="num">
                        {money(focus.cost)}
                      </Table.Td>
                      <Table.Td />
                      <Table.Td ta="right" className="num">
                        {money(focus.price)}
                      </Table.Td>
                    </Table.Tr>
                  </Table.Tbody>
                </Table>
              </ScrollArea>
              <Text size="sm" mt="xs">
                Profit <b>{money(focus.profit)}</b> after rounding.
              </Text>
              <Group gap="xs" mt="sm">
                <Button size="sm" variant="default" leftSection={<IconCopy size={16} />} onClick={() => copyText(internal, 'Internal sheet')}>
                  Copy text
                </Button>
                <Button size="sm" variant="default" leftSection={<IconPrinter size={16} />} onClick={() => onPrint('internal')}>
                  Internal PDF
                </Button>
              </Group>
            </>
          ) : (
            <Text c="dimmed" size="sm">
              Enter a quantity first.
            </Text>
          )}
        </Tabs.Panel>
      </Tabs>
    </Paper>
  )
}
