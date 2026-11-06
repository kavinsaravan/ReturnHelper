import {api} from '../api/client';
export class EmailParser {
  async parseEmail(content: string) {
    return api.parse(content, false);
  }
}
