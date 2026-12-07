import { useMutation, useQuery } from '@tanstack/react-query'
import { api } from './api'
import type { Modality } from '@/domain/types'

export const useHealth = () =>
  useQuery({ queryKey: ['health'], queryFn: () => api.health(), refetchInterval: 30_000, staleTime: 15_000 })

export const useAnalyze = (modality: Modality) =>
  useMutation({ mutationKey: ['analyze', modality], mutationFn: (p: { input: File | string; reference?: File }) => api.analyze(modality, p.input, p.reference) })
