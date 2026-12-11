import { ValidatedMethod } from 'meteor/mdg:validated-method';
import SimpleSchema from 'simpl-schema';
import { RateLimiterMixin } from 'ddp-rate-limiter-mixin';
import LibraryNodes from '/imports/api/library/LibraryNodes';
import { assertDocEditPermissionAsync } from '/imports/api/sharing/sharingPermissions';
import {
  renewDocIds,
  getFilter
} from '/imports/api/parenting/parentingFunctions';
import { rebuildNestedSetsAsync } from '/imports/api/parenting/parentingFunctions';

var snackbar;
if (Meteor.isClient) {
  snackbar = require(
    '/imports/client/ui/components/snackbars/SnackbarQueue'
  ).snackbar
}

const DUPLICATE_CHILDREN_LIMIT = 500;

const duplicateLibraryNode = new ValidatedMethod({
  name: 'libraryNodes.duplicate',
  validate: new SimpleSchema({
    _id: {
      type: String,
      max: 32,
    }
  }).validator(),
  mixins: [RateLimiterMixin],
  rateLimit: {
    numRequests: 4,
    timeInterval: 6000,
  },
  async run({ _id }) {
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

    let libraryNode = await LibraryNodes.findOneAsync(_id);
    if (!libraryNode) throw new Meteor.Error('not-found', 'Library node was not found');

    await assertDocEditPermissionAsync(libraryNode, this.userId);

    let nodes = await LibraryNodes.find({
      ...getFilter.descendants(libraryNode),
      removed: { $ne: true },
    }, {
      limit: DUPLICATE_CHILDREN_LIMIT + 1,
      sort: { left: 1 },
    }).fetchAsync();

    // Too many descendants: copy only the first ones
    if (nodes.length > DUPLICATE_CHILDREN_LIMIT) {
      nodes.pop();
    }

    // Give the docs new IDs without breaking internal references
    const allNodes = [libraryNode, ...nodes];
    renewDocIds({ docArray: allNodes });

    // Order the root node
    libraryNode.left += 0.5;

    // mikowals:batch-insert is still sync; it needs replacing before Meteor 3
    LibraryNodes.batchInsert(allNodes);

    // Tree structure changed by inserts, reorder the tree
    await rebuildNestedSetsAsync(LibraryNodes, libraryNode.root.id);

    return libraryNode._id;
  },
});

export default duplicateLibraryNode;
