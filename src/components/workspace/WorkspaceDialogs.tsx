'use client';

import React from 'react';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { Layout, LayoutContent, LayoutFooter } from '@astryxdesign/core/Layout';
import { VStack, HStack } from '@astryxdesign/core/Stack';
import { Card } from '@astryxdesign/core/Card';
import { Text } from '@astryxdesign/core/Text';
import { Button } from '@astryxdesign/core/Button';
import { TextArea } from '@astryxdesign/core/TextArea';
import { Divider } from '@astryxdesign/core/Divider';
import { Code } from '@astryxdesign/core/Code';
import { A4_TEMPLATES } from './workspaceData';

interface TemplatesDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  selectedTemplateId: string;
  onSelectTemplate: (templateId: string) => void;
}

export function TemplatesDialog({
  isOpen,
  onOpenChange,
  selectedTemplateId,
  onSelectTemplate,
}: TemplatesDialogProps) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={640}>
      <Layout
        header={
          <DialogHeader
            title="A4 Editorial Template Library"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent>
            <VStack gap={3}>
              <Text size="sm" color="secondary">
                Every sheet enforces ISO 216 A4 geometry (210 × 297 mm), 1-column reading order, and standard Unicode fonts.
              </Text>
              {A4_TEMPLATES.map((tpl) => {
                const isSelected = tpl.id === selectedTemplateId;
                return (
                  <Card
                    key={tpl.id}
                    variant={isSelected ? 'blue' : 'default'}
                    padding={4}
                  >
                    <HStack justify="between" align="start" wrap="wrap" gap={3}>
                      <VStack gap={1} className="flex-1 min-w-[200px]">
                        <HStack gap={2} align="center">
                          <Text weight="semibold" size="sm">
                            {tpl.name}
                          </Text>
                          <Code size="inherit">{tpl.parseRate}</Code>
                        </HStack>
                        <Text size="xsm" color="secondary">
                          {tpl.description}
                        </Text>
                        <Text type="code" size="xsm" color="secondary" className="font-mono">
                          {tpl.columns} • {tpl.margins} • {tpl.typeface}
                        </Text>
                      </VStack>
                      <Button
                        variant={isSelected ? 'primary' : 'secondary'}
                        size="sm"
                        label={isSelected ? 'Selected' : 'Use Sheet'}
                        onClick={() => {
                          onSelectTemplate(tpl.id);
                          onOpenChange(false);
                        }}
                      />
                    </HStack>
                  </Card>
                );
              })}
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack justify="end" gap={2} width="100%">
              <Button variant="secondary" label="Close" onClick={() => onOpenChange(false)} />
              <Button variant="primary" label="Open Full Builder" href="/builder" />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

interface ResumeCodeDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  value: string;
  onChange: (next: string) => void;
  onApply: () => void;
}

export function ResumeCodeDialog({
  isOpen,
  onOpenChange,
  value,
  onChange,
  onApply,
}: ResumeCodeDialogProps) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={720}>
      <Layout
        header={
          <DialogHeader
            title="Edit Canonical Resume Source"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent>
            <VStack gap={3}>
              <Text size="sm" color="secondary">
                Inspect or adjust the plain-text canonical hierarchy extracted by the 92-Rule Parser. Saving re-evaluates rule compliance deterministically.
              </Text>
              <TextArea
                label="Canonical A4 Resume Source"
                value={value}
                onChange={onChange}
                rows={16}
              />
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack justify="end" gap={2} width="100%">
              <Button variant="secondary" label="Cancel" onClick={() => onOpenChange(false)} />
              <Button
                variant="primary"
                label="Apply & Re-Verify Rules"
                onClick={() => {
                  onApply();
                  onOpenChange(false);
                }}
              />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

interface ExportA4DialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  documentName: string;
  totalScore: number;
  resumeSource: string;
}

export function ExportA4Dialog({
  isOpen,
  onOpenChange,
  documentName,
  totalScore,
  resumeSource,
}: ExportA4DialogProps) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={680}>
      <Layout
        header={
          <DialogHeader
            title="Export Validated A4 Sheet"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent>
            <VStack gap={4}>
              <HStack justify="between" align="center" wrap="wrap" gap={2}>
                <Code size="inherit">{documentName}</Code>
                <Text type="code" size="xsm" color="success" weight="semibold" className="font-mono">
                  ATS RULE SCORE: {totalScore} / 100 • ISO 216 A4 READY
                </Text>
              </HStack>

              <Card variant="default" padding={5} className="max-h-[420px] overflow-y-auto">
                <pre className="whitespace-pre-wrap font-sans text-[12px] leading-relaxed text-[var(--color-text-primary)]">
                  {resumeSource}
                </pre>
              </Card>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack justify="between" align="center" width="100%" wrap="wrap" gap={2}>
              <Text type="code" size="xsm" color="secondary" className="font-mono">
                0.75&quot; margins • Zero vector clipping
              </Text>
              <HStack gap={2}>
                <Button variant="secondary" label="Close" onClick={() => onOpenChange(false)} />
                <Button
                  variant="ink-export"
                  label="Print / Save A4 PDF"
                  onClick={() => {
                    if (typeof window !== 'undefined') {
                      window.print();
                    }
                  }}
                />
              </HStack>
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}

interface DocsDialogProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DocsDialog({ isOpen, onOpenChange }: DocsDialogProps) {
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={560}>
      <Layout
        header={
          <DialogHeader
            title="Editorial Workbench Specification"
            onOpenChange={onOpenChange}
          />
        }
        content={
          <LayoutContent>
            <VStack gap={3}>
              <Text size="sm" color="primary" weight="medium">
                Deterministic 92-Rule ATS Verification
              </Text>
              <Text size="sm" color="secondary">
                Scores are computed from fixed structural, chronological, density, keyword, and typographic checks. Identical documents always return identical rule outputs.
              </Text>
              <Divider />
              <Text size="sm" color="primary" weight="medium">
                Astryx + Hallmark Paper Standard
              </Text>
              <Text size="sm" color="secondary">
                Built on natural paper (#FAF9F5), charcoal ink (#141312), 1px hairline rules (#E2DFD4), royal quill blue (#1D4ED8) highlights, and ISO 216 A4 geometry.
              </Text>
            </VStack>
          </LayoutContent>
        }
        footer={
          <LayoutFooter hasDivider>
            <HStack justify="between" width="100%">
              <Button variant="ghost" label="Full FAQ" href="/faq" />
              <Button variant="primary" label="Done" onClick={() => onOpenChange(false)} />
            </HStack>
          </LayoutFooter>
        }
      />
    </Dialog>
  );
}
