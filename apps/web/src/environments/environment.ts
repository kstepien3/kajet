import { Environment } from './environment.interface';

export const environment: Environment = {
  get api(): string {
    return '/api';
  },
};
