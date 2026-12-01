import axios from 'axios';

describe('GET /api', () => {
  it('should return kajet-api status', async () => {
    const res = await axios.get('/api');

    expect(res.status).toBe(200);
    expect(res.data).toMatchObject({
      status: 'ok',
      service: 'kajet-api',
    });
  });
});
