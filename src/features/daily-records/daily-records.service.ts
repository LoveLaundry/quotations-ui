import billsApi from '../../api/bills-api'
import type { DailyRecordsResponse, VehicleLog, VehicleLogInput } from './types'

export const dailyRecordsApi = {
  get: (date: string) =>
    billsApi.get<DailyRecordsResponse>('/daily-records', { params: { date } }).then((r) => r.data),

  listVehicleLogs: (date?: string) =>
    billsApi
      .get<VehicleLog[]>('/daily-records/vehicle-logs', { params: date ? { date } : {} })
      .then((r) => r.data),

  createVehicleLog: (data: VehicleLogInput) =>
    billsApi.post<VehicleLog>('/daily-records/vehicle-logs', data).then((r) => r.data),

  updateVehicleLog: (id: string, data: VehicleLogInput) =>
    billsApi.put<VehicleLog>(`/daily-records/vehicle-logs/${id}`, data).then((r) => r.data),

  deleteVehicleLog: (id: string) => billsApi.delete(`/daily-records/vehicle-logs/${id}`),

  saveRemarks: (date: string, remarks: string) =>
    billsApi.put('/daily-records/remarks', { date, remarks }).then((r) => r.data),
}
