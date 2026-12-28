import { ConflictException, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { SocietyService } from './society.service';

describe('SocietyService wings and flats', () => {
  let service: SocietyService;
  let client: { query: jest.Mock; release: jest.Mock };
  let pool: { connect: jest.Mock; query: jest.Mock };

  beforeEach(() => {
    client = { query: jest.fn(), release: jest.fn() };
    pool = {
      connect: jest.fn().mockResolvedValue(client),
      query: jest.fn(),
    };
    service = new SocietyService(pool as unknown as Pool);
  });

  it('lists wings with active flat counts scoped to a society', async () => {
    pool.query.mockResolvedValueOnce({ rows: [{ id: 'wing-1', code: 'A', flatCount: 12 }] });

    const result = await service.listWings('society-1');

    expect(result).toHaveLength(1);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('WHERE w.society_id = $1'),
      ['society-1'],
    );
  });

  it('creates a normalized wing and writes an audit event in one transaction', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ id: 'wing-1', code: 'A', name: 'Alpha', isActive: true }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.createWing('society-1', 'user-1', {
      code: ' a ',
      name: ' Alpha ',
      sortOrder: 1,
    });

    expect(result.code).toBe('A');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('INSERT INTO wings'),
      ['society-1', 'A', 'Alpha', 1],
    );
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining("'wing.created'"), expect.any(Array));
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
    expect(client.release).toHaveBeenCalled();
  });

  it('reports duplicate wing codes as a conflict', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockRejectedValueOnce({ code: '23505' });

    await expect(service.createWing('society-1', 'user-1', {
      code: 'A',
      name: 'Alpha',
    })).rejects.toBeInstanceOf(ConflictException);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('does not create a flat under a wing from another society', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.createFlat('society-1', 'foreign-wing', 'user-1', {
      flatNumber: '101',
      floorNumber: 1,
    })).rejects.toBeInstanceOf(NotFoundException);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('creates a flat only after confirming the wing belongs to the society', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'wing-1' }] })
      .mockResolvedValueOnce({
        rows: [{ id: 'flat-1', wingId: 'wing-1', flatNumber: '101', floorNumber: 1, isActive: true }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.createFlat('society-1', 'wing-1', 'user-1', {
      flatNumber: '101',
      floorNumber: 1,
    });

    expect(result.flatNumber).toBe('101');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('society_id = $2 AND is_active = TRUE'),
      ['wing-1', 'society-1'],
    );
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('does not update a flat outside the requested society or wing', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.updateFlat('society-1', 'wing-1', 'foreign-flat', 'user-1', {
      isActive: false,
    })).rejects.toBeInstanceOf(NotFoundException);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('updates flat details and records an audit event', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({
        rows: [{ id: 'flat-1', wingId: 'wing-1', flatNumber: '102', floorNumber: 2, isActive: false }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.updateFlat('society-1', 'wing-1', 'flat-1', 'user-1', {
      flatNumber: '102',
      floorNumber: 2,
      isActive: false,
    });

    expect(result.flatNumber).toBe('102');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('f.society_id = $3'),
      ['flat-1', 'wing-1', 'society-1', '102', true, 2, false],
    );
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining("'flat.updated'"), expect.any(Array));
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
  });
});
