'use client';

import React, { useMemo, useState } from 'react';
import { Theme } from '@astryxdesign/core/theme';
import { Section } from '@astryxdesign/core/Section';
import { VStack, Stack, StackItem } from '@astryxdesign/core/Stack';
import { editorialWorkbenchTheme } from '@/themes/editorial-workbench/editorial-workbench.js';
import { WorkspaceHeader } from './WorkspaceHeader';
import { WorkspaceFoundationRail } from './WorkspaceFoundationRail';
import { WorkspaceWorkbenchPanel } from './WorkspaceWorkbenchPanel';
import {
  DocsDialog,
  ExportA4Dialog,
  ResumeCodeDialog,
  TemplatesDialog,
} from './WorkspaceDialogs';
import {
  CALIBRATED_RESUME_SOURCE,
  DEFAULT_DOCUMENT_NAME,
  DEFAULT_USER_LABEL,
  INITIAL_RESUME_SOURCE,
  MISSING_COMPETENCIES,
  getChecklistItems,
  getRuleLedgerRows,
  type TopNavSection,
  type WorkbenchTabId,
} from './workspaceData';

interface EditorialWorkspaceProps {
  initialUserName?: string;
}

export function EditorialWorkspace({ initialUserName }: EditorialWorkspaceProps) {
  const [activeSection, setActiveSection] = useState<TopNavSection>('workspace');
  const [activeTab, setActiveTab] = useState<WorkbenchTabId>('score-breakdown');
  const [documentName, setDocumentName] = useState<string>(DEFAULT_DOCUMENT_NAME);
  const [resumeSource, setResumeSource] = useState<string>(INITIAL_RESUME_SOURCE);
  const [draftCode, setDraftCode] = useState<string>(INITIAL_RESUME_SOURCE);
  const [isCalibrated, setIsCalibrated] = useState<boolean>(false);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('editorial-a4-single');

  const [isUploading, setIsUploading] = useState<boolean>(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const [templatesOpen, setTemplatesOpen] = useState<boolean>(false);
  const [editorOpen, setEditorOpen] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);
  const [docsOpen, setDocsOpen] = useState<boolean>(false);

  const userName = initialUserName?.trim() || DEFAULT_USER_LABEL;

  const hasAllCompetencies = useMemo(() => {
    const normalized = resumeSource.toLowerCase();
    return MISSING_COMPETENCIES.every((kw) => normalized.includes(kw.toLowerCase()));
  }, [resumeSource]);

  const effectiveCalibrated = isCalibrated || hasAllCompetencies;
  const checklistItems = useMemo(
    () => getChecklistItems(effectiveCalibrated),
    [effectiveCalibrated]
  );
  const ruleRows = useMemo(
    () => getRuleLedgerRows(effectiveCalibrated),
    [effectiveCalibrated]
  );
  const totalScore = useMemo(
    () => ruleRows.reduce((sum, row) => sum + row.earned, 0),
    [ruleRows]
  );

  const handleAutoCalibrate = () => {
    setIsCalibrated(true);
    setResumeSource(CALIBRATED_RESUME_SOURCE);
    setDraftCode(CALIBRATED_RESUME_SOURCE);
  };

  const handleResetCalibration = () => {
    setIsCalibrated(false);
    setResumeSource(INITIAL_RESUME_SOURCE);
    setDraftCode(INITIAL_RESUME_SOURCE);
  };

  const handleUploadFile = async (file: File) => {
    setIsUploading(true);
    setUploadNotice(null);
    setDocumentName(file.name);

    try {
      if (file.name.toLowerCase().endsWith('.txt')) {
        const text = await file.text();
        if (text.trim().length > 0) {
          setResumeSource(text.trim());
          setDraftCode(text.trim());
        }
        setUploadNotice(`Loaded ${file.name} (${file.size} bytes) into workbench.`);
      } else {
        setUploadNotice(`Queued ${file.name} for deterministic A4 verification.`);
      }
    } catch {
      setUploadNotice(`Unable to read ${file.name}; retaining active baseline.`);
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenEditor = () => {
    setDraftCode(resumeSource);
    setEditorOpen(true);
  };

  const handleApplyResumeCode = () => {
    setResumeSource(draftCode);
  };

  return (
    <Theme theme={editorialWorkbenchTheme} mode="light">
      <Section
        variant="transparent"
        padding={0}
        className="min-h-screen w-full overflow-x-clip bg-[var(--color-background-body)] text-[var(--color-text-primary)]"
      >
        <VStack gap={0} className="min-h-screen w-full">
          <WorkspaceHeader
            activeSection={activeSection}
            onSelectSection={setActiveSection}
            userName={userName}
            onOpenDocs={() => setDocsOpen(true)}
            onOpenExport={() => setExportOpen(true)}
          />

          <Stack
            as="main"
            gap={0}
            className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8"
          >
            <StackItem className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
              <StackItem className="lg:col-span-4 min-w-0">
                <WorkspaceFoundationRail
                  checklistItems={checklistItems}
                  isUploading={isUploading}
                  uploadNotice={uploadNotice}
                  onUploadFile={handleUploadFile}
                  onBrowseTemplates={() => setTemplatesOpen(true)}
                />
              </StackItem>

              <StackItem className="lg:col-span-8 min-w-0">
                <WorkspaceWorkbenchPanel
                  activeSection={activeSection}
                  onSelectSection={setActiveSection}
                  activeTab={activeTab}
                  onSelectTab={setActiveTab}
                  documentName={documentName}
                  isCalibrated={effectiveCalibrated}
                  ruleRows={ruleRows}
                  totalScore={totalScore}
                  selectedTemplateId={selectedTemplateId}
                  onSelectTemplate={setSelectedTemplateId}
                  onAutoCalibrate={handleAutoCalibrate}
                  onResetCalibration={handleResetCalibration}
                  onOpenEditor={handleOpenEditor}
                  onOpenExport={() => setExportOpen(true)}
                />
              </StackItem>
            </StackItem>
          </Stack>
        </VStack>

        <TemplatesDialog
          isOpen={templatesOpen}
          onOpenChange={setTemplatesOpen}
          selectedTemplateId={selectedTemplateId}
          onSelectTemplate={setSelectedTemplateId}
        />

        <ResumeCodeDialog
          isOpen={editorOpen}
          onOpenChange={setEditorOpen}
          value={draftCode}
          onChange={setDraftCode}
          onApply={handleApplyResumeCode}
        />

        <ExportA4Dialog
          isOpen={exportOpen}
          onOpenChange={setExportOpen}
          documentName={documentName}
          totalScore={totalScore}
          resumeSource={resumeSource}
        />

        <DocsDialog isOpen={docsOpen} onOpenChange={setDocsOpen} />
      </Section>
    </Theme>
  );
}
