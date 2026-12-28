import '../styles/base.css';
import '../styles/panels.css';
import '../styles/bubble-studio.css';
import '../styles/animations.css';

import { leftTelemetryPanelHtml } from './leftTelemetryPanel';
import { rightActionControlsInnerHtml, rightActionPanelHtml } from './rightActionPanel';
import { speechBubbleHtml } from './speechBubble';
import { studioModalHtml } from './studioModal';
import { characterStudioModalHtml } from './characterStudioModal';
import { longMemoryModalHtml } from './longMemoryModal';
import { notificationModalHtml } from './notificationModal';
import { p2pArenaModalHtml } from './p2pArenaModal';
import { pcControlModalHtml } from './pcControlModal';
import { ocrTranslateModalHtml } from './ocrTranslateModal';
import { workspaceChatModalHtml } from './workspaceChatModal';

let mounted = false;

export function mountUi() {
  if (mounted) return;
  const root = document.getElementById('app-ui');
  if (!root) return;
  root.innerHTML = [
    leftTelemetryPanelHtml,
    rightActionPanelHtml,
    speechBubbleHtml,
    studioModalHtml,
    characterStudioModalHtml,
    longMemoryModalHtml,
    notificationModalHtml,
    p2pArenaModalHtml,
    pcControlModalHtml,
    ocrTranslateModalHtml,
    '<div id="tarot-modal-host"></div>',
    '<div id="mini-screen-panel-host"></div>',
    `<div id="anim-manager-modal-host"><div id="anim-pane-actions-boot" style="display: none;">${rightActionControlsInnerHtml}</div></div>`,
    '<div id="english-coach-modal-host"></div>',
    '<div id="smart-dropzone-modal-host"></div>',
    workspaceChatModalHtml,
    '<div id="siri-voice-overlay-host"></div>',
    '<div id="live-web-app-modal-host"></div>',
    '<div id="slam-training-modal-host"></div>',
    '<div id="master-math-modal-host"></div>',
    '<div id="book-studio-modal-host"></div>',
    '<div id="storage-manager-modal-host"></div>',
    '<div id="head-avatar-studio-host"></div>',
  ].join('\n');
  mounted = true;
}

