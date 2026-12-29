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
    service = new PaymentsService(pool as unknown as Pool, { sendToUser: jest.fn() } as never);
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

  it('returns financial dashboard totals from society-scoped contributions and payments', async () => {
    pool.query
      .mockResolvedValueOnce({ rows: [{
        pendingContributions: 3, paidContributions: 7,
        outstandingAmount: '1500.00', collectedAmount: '3500.00',
        eventCount: 2, contributingFlatCount: 7,
      }] })
      .mockResolvedValueOnce({ rows: [{
        pendingPayments: 1, approvedPayments: 7, rejectedPayments: 0,
      }] });

    const result = await service.dashboard('society-1');

    expect(result).toMatchObject({
      pendingContributions: 3, paidContributions: 7,
      outstandingAmount: '1500.00', collectedAmount: '3500.00',
      pendingPayments: 1, approvedPayments: 7,
    });
    expect(pool.query).toHaveBeenNthCalledWith(1, expect.stringContaining('WHERE e.society_id = $1'), ['society-1']);
  });

  it('returns event-wise flat ledger rows', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ eventTitle: 'Ganesh Pooja', flatNumber: 'A-101', amountDue: '500' }] });

    const result = await service.ledger('society-1', 'event-1');

    expect(result).toHaveLength(1);
    expect(pool.query).toHaveBeenCalledWith(expect.stringContaining('LEFT JOIN LATERAL'), ['society-1', 'event-1']);
  });

  it('allows a member to retrieve only their own approved receipt', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ receiptNumber: 'GP-20270101-ABCDEF12', amount: '500' }] });

    const result = await service.receipt('society-1', 'payment-1', 'member-1');

    expect(result.receiptNumber).toBe('GP-20270101-ABCDEF12');
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('p.submitted_by_user_id = $4'),
      ['payment-1', 'society-1', false, 'member-1'],
    );
  });

  it('rejects a receipt request by a different member', async () => {
    pool.query.mockResolvedValueOnce({ rows: [] });

    await expect(service.receipt('society-1', 'payment-1', 'other-member'))
      .rejects.toBeInstanceOf(NotFoundException);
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
