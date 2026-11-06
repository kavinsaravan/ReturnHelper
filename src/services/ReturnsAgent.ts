import {api} from '../api/client';
import type {ReturnInitiationRequest} from '../types/ReturnRequest';
export class ReturnsAgent {
  async initiateReturn(request: ReturnInitiationRequest) {
    return api.create(request, `return-${Date.now()}`);
  }
}
