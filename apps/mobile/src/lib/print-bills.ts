import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

const fallbackCleanupMs = 60_000;

/**
 * Prints HTML through a hidden iframe. The frame is removed only after the browser reports that printing
 * finished (`afterprint`), because Firefox and Safari return from `print()` while the dialog is still open.
 */
export function printInFrame(html: string, title: string, doc: Document = document) {
  return new Promise<void>((resolve) => {
    const frame = doc.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      frame.remove();
      resolve();
    };
    frame.onload = () => {
      const target = frame.contentWindow;
      if (!target) return finish();
      target.document.title = title;
      target.addEventListener('afterprint', finish);
      setTimeout(finish, fallbackCleanupMs);
      target.focus();
      target.print();
    };
    frame.srcdoc = html;
    doc.body.appendChild(frame);
  });
}

/** Print an invoice document: browser print dialog on web (Save as PDF), PDF share sheet on native. */
export async function printBills(html: string, fileName = 'racun') {
  if (Platform.OS === 'web') return printInFrame(html, fileName);
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileName });
  } else {
    await Print.printAsync({ uri });
  }
}
