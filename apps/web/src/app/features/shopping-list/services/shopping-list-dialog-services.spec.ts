import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { type ZenDialogOptions, ZenDialogRef, ZenDialogService } from '@ui/dialog';

import { PantryStapleDeleteDialog } from '../components/pantry-staple-delete-dialog/pantry-staple-delete-dialog';
import { PantryStapleFormDialog } from '../components/pantry-staple-form-dialog/pantry-staple-form-dialog';
import { ShareShoppingListDialog } from '../components/share-shopping-list-dialog/share-shopping-list-dialog';
import { createMockPantryStaple, createMockShoppingListItem } from '../testing/mock-shopping-list';
import { PantryStapleDialogService } from './pantry-staple-dialog.service';
import { ShareShoppingListDialogService } from './share-shopping-list-dialog.service';

function setup() {
  const openSpy = vi.fn<(component: unknown, options: ZenDialogOptions) => ZenDialogRef<void>>(
    () => new ZenDialogRef(new Promise<void>(() => undefined), () => undefined)
  );
  TestBed.configureTestingModule({
    providers: [{ provide: ZenDialogService, useValue: { open: openSpy } }],
  });

  return {
    pantryDialogs: TestBed.inject(PantryStapleDialogService),
    shareDialog: TestBed.inject(ShareShoppingListDialogService),
    openSpy,
  };
}

afterEach(() => {
  TestBed.resetTestingModule();
});

describe('PantryStapleDialogService', () => {
  it('should open the form dialog in add mode with the add header', () => {
    const { pantryDialogs, openSpy } = setup();

    pantryDialogs.openForm(null);

    expect(openSpy).toHaveBeenCalledWith(PantryStapleFormDialog, {
      header: 'Add pantry staple',
      closeLabel: 'Close',
      size: 'md',
      inputs: { staple: null },
    });
  });

  it('should open the form dialog in edit mode seeded with the staple', () => {
    const { pantryDialogs, openSpy } = setup();
    const staple = createMockPantryStaple({ name: 'Olive oil' });

    pantryDialogs.openForm(staple);

    expect(openSpy).toHaveBeenCalledWith(PantryStapleFormDialog, {
      header: 'Edit pantry staple',
      closeLabel: 'Close',
      size: 'md',
      inputs: { staple },
    });
  });

  it('should open the delete confirmation with the staple name', () => {
    const { pantryDialogs, openSpy } = setup();
    const staple = createMockPantryStaple({ name: 'Olive oil' });

    pantryDialogs.confirmDelete(staple);

    expect(openSpy).toHaveBeenCalledWith(PantryStapleDeleteDialog, {
      header: 'Delete staple',
      closeLabel: 'Close',
      size: 'sm',
      inputs: { name: 'Olive oil' },
    });
  });
});

describe('ShareShoppingListDialogService', () => {
  it('should open the share dialog with the current items', () => {
    const { shareDialog, openSpy } = setup();
    const items = [createMockShoppingListItem({ name: 'Milk', aisle: 'dairy' })];

    shareDialog.open(items);

    expect(openSpy).toHaveBeenCalledWith(ShareShoppingListDialog, {
      header: 'Share shopping list',
      closeLabel: 'Close',
      size: 'md',
      inputs: { items },
    });
  });
});
