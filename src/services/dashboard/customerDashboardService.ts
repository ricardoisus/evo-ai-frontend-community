import api from '@/services/core/api';
import { extractData } from '@/utils/apiHelpers';
import type {
  CustomerDashboardParams,
  CustomerDashboardResponse,
  StageFlowItem,
  StageFlowParams,
  StageFlowResponse,
} from '@/types/analytics/dashboard';

class CustomerDashboardService {
  async getCustomerDashboard(params: CustomerDashboardParams = {}): Promise<CustomerDashboardResponse> {
    const response = await api.get('/dashboard/customer', { params });
    return extractData<CustomerDashboardResponse>(response);
  }

  /** Avanço por etapa, por dia: negócios que entraram em cada etapa do funil. */
  async getStageFlow(params: StageFlowParams = {}): Promise<StageFlowResponse> {
    const response = await api.get('/dashboard/stage_flow', { params });
    return extractData<StageFlowResponse>(response);
  }

  /** Negócios de uma célula (etapa x dia) da matriz. */
  async getStageFlowItems(params: StageFlowParams & { stage_id: string; date: string }): Promise<StageFlowItem[]> {
    const response = await api.get('/dashboard/stage_flow_items', { params });
    return extractData<{ items: StageFlowItem[] }>(response).items;
  }
}

export const customerDashboardService = new CustomerDashboardService();
