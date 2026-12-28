import { ConflictException, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { PaymentsService } from './payments.service';

describe('PaymentsService', () => {
  let service: PaymentsService;
  let client: { query: jest.Mock; release: jest.Mock };
  let pool: { connect: jest.Mock; query: jest.Mock };

  beforeEach(() => {
    client = { query: jest.fn(), release: jest.fn() };
    pool = { connect: jest.fn().mockResolvedValue(client), query: jest.fn() };
    service = new PaymentsService(pool as unknown as Pool);
  });

  it('submits a payment for the exact pending contribution and writes audit log', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'contribution-1', amount_due: '500', status: 'pending' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'payment-1', status: 'pending' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.submit('society-1', 'contribution-1', 'user-1', {
      amount: 500, paymentMethod: 'upi', transactionReference: 'UPI-123',
    });

    expect(result.id).toBe('payment-1');
    expect(client.query).toHaveBeenNthCalledWith(4,
      expect.stringContaining('INSERT INTO contribution_payments'),
      ['society-1', 'contribution-1', 500, 'upi', 'UPI-123', null, 'user-1']);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('rejects a payment amount that differs from the contribution', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'contribution-1', amount_due: '500', status: 'pending' }] });

    await expect(service.submit('society-1', 'contribution-1', 'user-1', {
      amount: 450, paymentMethod: 'cash',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('approves a pending payment, marks contribution paid and issues a receipt reference', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{
        id: 'payment-1', contributionId: 'contribution-1', amount: '500',
        status: 'pending', amountDue: '500', contributionStatus: 'pending',
      }] })
      .mockResolvedValueOnce({ rows: [{ id: 'payment-1', status: 'approved', receiptNumber: 'GP-20270101-PAYMENT' }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.decide('society-1', 'payment-1', 'treasurer-1', {
      status: 'approved', reviewNote: 'Cash received',
    });

    expect(result.status).toBe('approved');
    expect(client.query).toHaveBeenNthCalledWith(4,
      expect.stringContaining("SET status = 'paid'"), ['contribution-1']);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('rejects a payment outside the society', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.decide('society-1', 'foreign-payment', 'user-1', {
      status: 'approved',
    })).rejects.toBeInstanceOf(NotFoundException);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });

  it('prevents a second pending payment for the same contribution', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'contribution-1', amount_due: '500', status: 'pending' }] })
      .mockResolvedValueOnce({ rows: [{ id: 'existing-payment' }] });

    await expect(service.submit('society-1', 'contribution-1', 'user-1', {
      amount: 500, paymentMethod: 'cash',
    })).rejects.toBeInstanceOf(ConflictException);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });
});
