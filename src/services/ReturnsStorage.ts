import {api, request} from '../api/client';
import type {ReturnRequest} from '../types/ReturnRequest';
/** Redux/AsyncStorage supplies the offline cache; the API is the durable source of truth. */
export class ReturnsStorage {
  getAllReturns() {
    return api.all();
  }
  getReturn(id: string) {
    return request<ReturnRequest>(`/returns/${encodeURIComponent(id)}`);
  }
}
