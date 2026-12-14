import type { ExportStore } from '../../src/core/storage';

/** Keeps export files in memory; signed links are plain, readable URLs. */
export class FakeExportStore implements ExportStore {
  readonly objects = new Map<string, string>();
  readonly deleted: string[] = [];
  private putFailures = 0;

  async put(name: string, body: string) {
    if (this.putFailures > 0) {
      this.putFailures--;
      throw new Error('simulated upload failure');
    }
    this.objects.set(name, body);
  }

  async delete(name: string) {
    this.objects.delete(name);
    this.deleted.push(name);
  }

  async signedUrl(name: string, o: { at: Date; expiresInSeconds: number; downloadName: string }) {
    return `https://storage.example/${name}?expires=${o.expiresInSeconds}&file=${o.downloadName}`;
  }

  failNextPut(times = 1) {
    this.putFailures = times;
  }

  /** The parsed export file for a request id. */
  file(id: string) {
    const body = this.objects.get(`${id}.json`);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return body === undefined ? undefined : (JSON.parse(body) as any);
  }
}
