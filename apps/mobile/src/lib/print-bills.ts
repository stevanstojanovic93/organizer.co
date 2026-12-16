import { Platform } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

/** Print an invoice document: browser print dialog on web (Save as PDF), PDF share sheet on native. */
export async function printBills(html: string, fileName = 'racun') {
  if (Platform.OS === 'web') {
    await new Promise<void>((resolve) => {
      const frame = document.createElement('iframe');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
      frame.onload = () => {
        const target = frame.contentWindow;
        if (!target) return resolve();
        target.document.title = fileName;
        target.focus();
        target.print();
        setTimeout(() => { frame.remove(); resolve(); }, 1000);
      };
      frame.srcdoc = html;
      document.body.appendChild(frame);
    });
    return;
  }
  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: fileName });
  } else {
    await Print.printAsync({ uri });
  }
}
