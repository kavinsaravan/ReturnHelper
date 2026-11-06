import retailers from '../../shared/retailers.json';
/** Retailer processing runs on the backend; the client never fabricates a successful return. */
export class RetailerAutomation {
  getSupportedRetailers() {
    return retailers.map((r) => r.name);
  }
  isRetailerSupported(name: string) {
    return retailers.some((r) => r.name === name);
  }
}
