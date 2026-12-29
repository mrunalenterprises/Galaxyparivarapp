import { ConflictException, NotFoundException } from '@nestjs/common';
import { Pool } from 'pg';
import { MembersService } from './members.service';

describe('MembersService profile updates', () => {
  let service: MembersService;
  let client: { query: jest.Mock; release: jest.Mock };
  let pool: { connect: jest.Mock };

  beforeEach(() => {
    client = { query: jest.fn(), release: jest.fn() };
    pool = { connect: jest.fn().mockResolvedValue(client) };
    service = new MembersService(pool as unknown as Pool);
  });

  it('updates a member within the requested society and records an audit event', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] }) // BEGIN
      .mockResolvedValueOnce({
        rows: [{
          id: 'member-1',
          fullName: 'Updated Member',
          mobileNumber: '9876543210',
          email: 'member@example.com',
          isActive: true,
        }],
      })
      .mockResolvedValueOnce({ rows: [] }) // audit insert
      .mockResolvedValueOnce({ rows: [] }); // COMMIT

    const result = await service.updateMember('society-1', 'member-1', 'user-1', {
      fullName: ' Updated Member ',
      mobileNumber: '9876543210',
      email: ' MEMBER@EXAMPLE.COM ',
    });

    expect(result.fullName).toBe('Updated Member');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('WHERE id = $1 AND society_id = $2'),
      ['member-1', 'society-1', 'Updated Member', '9876543210', 'member@example.com'],
    );
    expect(client.query).toHaveBeenNthCalledWith(
      3,
      expect.stringContaining("'member.updated'"),
      expect.arrayContaining(['society-1', 'user-1', 'member-1']),
    );
    expect(client.release).toHaveBeenCalled();
  });

  it('does not update a member outside the requested society', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.updateMember('society-1', 'other-member', 'user-1', {
      fullName: 'Member Name',
      mobileNumber: '9876543210',
    })).rejects.toBeInstanceOf(NotFoundException);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('creates a pending membership for an existing member in the same society', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'flat-1' }] })
      .mockResolvedValueOnce({
        rows: [{
          id: 'membership-1', flatId: 'flat-1', memberId: 'member-1',
          relationship: 'family', familyRelation: 'daughter', status: 'pending_approval',
        }],
      })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    const result = await service.createMembership('society-1', 'user-1', {
      flatId: 'flat-1',
      memberId: 'member-1',
      relationship: 'family',
      familyRelation: 'daughter',
    });

    expect(result.status).toBe('pending_approval');
    expect(client.query).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('m.society_id = $2'),
      ['flat-1', 'society-1', 'member-1'],
    );
    expect(client.query).toHaveBeenNthCalledWith(3, expect.stringContaining('INSERT INTO flat_memberships'), [
      'flat-1', 'member-1', 'family', 'daughter',
    ]);
    expect(client.query).toHaveBeenLastCalledWith('COMMIT');
  });

  it('rejects linking a member from another society', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await expect(service.createMembership('society-1', 'user-1', {
      flatId: 'flat-1',
      memberId: 'foreign-member',
      relationship: 'owner',
    })).rejects.toBeInstanceOf(NotFoundException);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

  it('returns a conflict when the same member is linked twice to a flat', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ id: 'flat-1' }] })
      .mockRejectedValueOnce({ code: '23505' });

    await expect(service.createMembership('society-1', 'user-1', {
      flatId: 'flat-1',
      memberId: 'member-1',
      relationship: 'family',
    })).rejects.toBeInstanceOf(ConflictException);

    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
  });


  it('returns only the authenticated linked member and active family memberships', async () => {
    const query = jest.fn().mockResolvedValue({ rows: [{
      memberId: 'member-1', fullName: 'Asha Member',
      memberships: [{ flatNumber: 'A-101', relationship: 'owner' }],
    }] });
    const profileService = new MembersService({ query } as unknown as Pool);
    const result = await profileService.getMyProfile('society-1', 'user-1');
    expect(result.memberId).toBe('member-1');
    expect(result.memberships).toHaveLength(1);
    expect(query).toHaveBeenCalledWith(expect.stringContaining('m.linked_user_id = $2'), ['society-1', 'user-1']);
  });

  it('rejects account linking when no active same-phone account/member match exists', async () => {
    client.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });
    await expect(service.linkLoginAccount('society-1', 'member-1', 'user-1', 'admin-1'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(client.query).toHaveBeenCalledWith('ROLLBACK');
    expect(client.release).toHaveBeenCalled();
  });

});
