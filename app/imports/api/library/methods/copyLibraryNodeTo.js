import { ValidatedMethod } from 'meteor/mdg:validated-method';
import SimpleSchema from 'simpl-schema';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import { RefSchema } from '/imports/api/parenting/ChildSchema';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import {
  assertDocCopyPermissionAsync,
  assertDocEditPermissionAsync
} from '/imports/api/sharing/sharingPermissions';
import {
  setLineageOfDocs,
  renewDocIds,
  getFilter
} from '/imports/api/parenting/parentingFunctions';
import { rebuildNestedSetsAsync } from '/imports/api/parenting/parentingFunctions';
import { fetchDocByRefAsync } from '/imports/api/parenting/parentingFunctions';

var snackbar;
if (Meteor.isClient) {
  snackbar = require(
    '/imports/client/ui/components/snackbars/SnackbarQueue'
  ).snackbar
}

const DUPLICATE_CHILDREN_LIMIT = 500;

const copyLibraryNodeTo = new ValidatedMethod({
  name: 'libraryNodes.copyTo',
  validate: new SimpleSchema({
    _id: {
      type: String,
      max: 32,
    },
    parent: {
      type: RefSchema,
    },
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 1,
    timeInterval: 10000,
  },
  async run({ _id, parent }) {
    if (parent.collection !== 'libraryNodes' && parent.collection !== 'libraries') {
      throw new Meteor.Error('Invalid destination',
        'Library documents can only be copied to destinations inside other libraries'
      );
    }

    // RA: the browser only warns when the copy will be cut short; the server makes the copies
    // (on Meteor 2.16 a simulation ends at its first await)
    if (this.isSimulation) {
      const node = LibraryNodes.findOne(_id);
      if (!node) return;
      const count = LibraryNodes.find({
        ...getFilter.descendants(node),
        removed: { $ne: true },
      }, { limit: DUPLICATE_CHILDREN_LIMIT + 1, fields: { _id: 1 } }).count();
      if (count > DUPLICATE_CHILDREN_LIMIT) {
        snackbar({
          text: `Only the first ${DUPLICATE_CHILDREN_LIMIT} children were duplicated`,
        });
      }
      return;
    }

    const libraryNode = await LibraryNodes.findOneAsync(_id);
    if (!libraryNode) throw new Meteor.Error('not-found', 'Library node was not found');

    const parentDoc = await fetchDocByRefAsync(parent);
    await assertDocCopyPermissionAsync(libraryNode, this.userId);
    await assertDocEditPermissionAsync(parentDoc, this.userId);

    // RA: where the copies go. Upstream left them rooted in the source library, under their old
    // parent, so a copy to another library landed in the source library instead (which a user
    // allowed only to copy could not otherwise edit), and copying to a library's top level
    // failed on `parentDoc.root.id`.
    const destinationLibraryId = parent.collection === 'libraries' ? parent.id : parentDoc.root.id;
    const destinationParentId = parent.collection === 'libraryNodes' ? parent.id : undefined;

    let decendants = await LibraryNodes.find({
      ...getFilter.descendants(libraryNode),
      removed: { $ne: true },
    }, {
      limit: DUPLICATE_CHILDREN_LIMIT + 1,
      sort: { left: 1 },
    }).fetchAsync();

    // Too many descendants: copy only the first ones
    if (decendants.length > DUPLICATE_CHILDREN_LIMIT) {
      decendants.pop();
    }

    const nodes = [libraryNode, ...decendants];

    // Give the docs new IDs without breaking internal references
    renewDocIds({ docArray: nodes });

    // RA: move the copies into the destination library
    nodes.forEach(doc => {
      doc.root = { collection: 'libraries', id: destinationLibraryId };
    });
    if (destinationParentId) {
      libraryNode.parentId = destinationParentId;
    } else {
      delete libraryNode.parentId;
    }

    // Order the root node
    libraryNode.left = Number.MAX_SAFE_INTEGER - 1;
    libraryNode.right = Number.MAX_SAFE_INTEGER;

    // mikowals:batch-insert is still sync; it needs replacing before Meteor 3
    LibraryNodes.batchInsert(nodes);

    // Tree structure changed by inserts, reorder the tree
    await rebuildNestedSetsAsync(LibraryNodes, destinationLibraryId);
  },
});

export default copyLibraryNodeTo;
